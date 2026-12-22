/**
 * Shivallix clock (Google Apps Script, account prajapatijay644@gmail.com).
 *
 * GitHub's own schedule can start hours late, so this script is the clock: a trigger runs tick() every
 * minute, and at each slot it starts a GitHub job (workflow_dispatch starts within about a minute):
 *   - "Auto-post Shivallix content" every half hour from 9:01 am to 9:31 pm India time, and a last time at 9:51 pm,
 *   - "Morning lead finder" at 7:00 am India time.
 * Each job decides itself what is due and never does the same work twice, so the next start is a safe retry:
 * it only picks up what the one before missed.
 *
 * The GitHub token is NOT stored here: it is read at run time from Firestore social_config/github
 * (the same token the social dashboard's "Sync now" button uses), as this Google account.
 *
 * Setup (once): run setup() from the editor and allow the permissions. It creates the 1-minute trigger.
 *
 * Self-update: every 10 minutes tick() checks appscript/ on GitHub main and, when it changed, writes the new
 * Code.gs and appsscript.json into this project through the Apps Script API (needs "Google Apps Script API"
 * switched on once at https://script.google.com/home/usersettings). Nothing has to be pasted after a merge.
 */
const PROJECT = 'shivallix-agency-web';
const OWNER = 'Jay-develops', REPO = 'shivallix-social';
// Start times in UTC.
// Posts: queue times are on the hour or half hour, 9:00 am to 9:30 pm IST (Jay's rule: nothing between 10 pm and 9 am).
// 9:01 am IST = 03:31 UTC; the last regular start is 9:31 pm IST = 16:01 UTC.
const POST_SLOTS = [];
for (let m = 3 * 60 + 31; m <= 16 * 60 + 1; m += 30) POST_SLOTS.push({ h: Math.floor(m / 60), m: m % 60 });
POST_SLOTS.push({ h: 16, m: 21 });
const JOBS = [
  { name: 'auto-post', workflow: 'autopost.yml', tag: '', slots: POST_SLOTS },
  // Lead finder: 01:30 UTC = 7:00 am IST. "schedule" makes it respect the on/off switch in the tools panel.
  { name: 'lead finder', workflow: 'finder.yml', tag: '_finder', inputs: { reason: 'schedule' }, slots: [{ h: 1, m: 30 }, { h: 1, m: 50 }] },
];

function tick() {
  const now = new Date();
  const props = PropertiesService.getScriptProperties();
  let firstError = null;
  for (const job of JOBS) {
    for (const s of job.slots) {
      const at = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), s.h, s.m);
      const key = 'done_' + new Date(at).toISOString().slice(0, 16) + job.tag;
      // due in the last 10 minutes and not started yet
      if (now.getTime() >= at && now.getTime() - at < 10 * 60000 && !props.getProperty(key)) {
        // Marked done only once GitHub accepted the start: a refused start is tried again on the next minute,
        // and a problem with one job never stops the other.
        try { startJob_(job, 'clock ' + key.slice(5, 21)); props.setProperty(key, '1'); }
        catch (e) { firstError = firstError || e; }
      }
    }
  }
  // Daily YouTube stats file in Drive, a little after the 06:00 IST sync (00:30 UTC) has finished.
  const statsAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 15);
  const statsKey = 'done_' + new Date(statsAt).toISOString().slice(0, 16) + '_stats';
  if (now.getTime() >= statsAt && now.getTime() - statsAt < 10 * 60000 && !props.getProperty(statsKey)) {
    try { exportYouTubeStats(); props.setProperty(statsKey, '1'); }
    catch (e) { firstError = firstError || e; }
  }
  // Keeps this script's own code in step with appscript/ on GitHub main (see selfUpdate_).
  try { selfUpdate_(props, false); } catch (e) { console.log('Self-update skipped: ' + e.message); }
  cleanup_(props);
  if (firstError) throw firstError;   // shows up in the Executions list
}

/** Start a GitHub job now. */
function startJob_(job, why) {
  const tok = githubToken_();
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${job.workflow}/dispatches`, {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify(job.inputs ? { ref: 'main', inputs: job.inputs } : { ref: 'main' }),
  });
  const ok = res.getResponseCode() === 204;
  console.log(`${why}: GitHub job "${job.name}" ${ok ? 'started' : 'NOT started (' + res.getResponseCode() + ')'}`);
  if (!ok) throw new Error('GitHub did not start the ' + job.name + ' job: ' + res.getResponseCode());
}
// Handy to run by hand from the editor.
function postNow() { startJob_(JOBS[0], 'by hand'); }
function findNow() { startJob_(JOBS[1], 'by hand'); }

function githubToken_() {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/social_config/github`;
  const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Could not read the GitHub token from Firestore: ' + res.getResponseCode());
  const t = JSON.parse(res.getContentText()).fields?.token?.stringValue;
  if (!t) throw new Error('No GitHub token saved (social.shivallix.in → Settings → GitHub token).');
  return t;
}

function cleanup_(props) {
  const old = Date.now() - 3 * 86400000;
  for (const k of props.getKeys()) if (k.startsWith('done_') && Date.parse(k.slice(5, 21) + ':00Z') < old) props.deleteProperty(k);
}

/** Run once: replaces any old trigger with one that runs tick() every minute, then checks each part.
 * Every check runs even if an earlier one fails, and the log lists exactly what failed and why. */
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  console.log('Clock set: tick() every minute. Start times (UTC): ' + JOBS.map(j => j.name + ' ' + j.slots.map(s => s.h + ':' + String(s.m).padStart(2, '0')).join(', ')).join(' · '));
  const checks = [
    ['Firestore and GitHub token', () => githubToken_()],
    ['Drive folder "YouTube stats"', () => statsFolder_()],
    ['Apps Script API (self-update)', () => scriptContent_()],
  ];
  const failed = [];
  for (const [name, fn] of checks) {
    try { fn(); console.log('OK: ' + name); }
    catch (e) { failed.push(name + ': ' + e.message); console.log('FAILED: ' + name + ': ' + e.message); }
  }
  if (failed.length) throw new Error(failed.length + ' check(s) failed. ' + failed.join(' | '));
}

/* ───────────── Daily YouTube stats → Google Drive ─────────────
 * Copies what the 4-hourly dashboard sync already saved in Firestore (social_metrics) into one dated
 * JSON file per YouTube channel, in the Drive folder "YouTube stats" of this Google account, so Claude
 * can read the numbers there. Uses no GitHub minutes and no new YouTube permission.
 * Drive access goes through DriveApp (full Drive permission); it only writes in the "YouTube stats" folder.
 */
function exportYouTubeStats() {
  const folder = statsFolder_();
  const day = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  const accounts = fsList_('social_accounts').filter(a => a.platform === 'youtube' && a.enabled !== false);
  let saved = 0;
  for (const a of accounts) {
    const m = fsGet_('social_metrics/' + a.id);
    if (!m) continue;
    const posts = (m.posts || []).slice(0, 100).map(p => ({
      id: p.id, title: p.title, url: p.url, published: p.date, type: p.type, durationSecs: p.duration,
      views: p.views, likes: p.likes, comments: p.comments, shares: p.shares,
      watchMinutes90d: p.watchMinutes, avgViewSecs90d: p.avgViewSecs, avgViewPct90d: p.avgViewPct,
      subscribersGained90d: p.subsGained,
    }));
    const out = {
      channel: a.name, handle: a.handle || '', channelId: a.externalId, url: a.url,
      exportedAt: new Date().toISOString(), lastSync: m.updatedAt || null,
      totals: m.totals || {},
      periods: m.periods || {},
      trafficSources28d: m.trafficSources28d || [],
      daily90d: (m.daily || []).slice(-90),
      subscribersHistory: (m.followersHistory || []).slice(-60).map(h => ({ date: h.date, subscribers: h.followers })),
      videos: posts,
      warnings: m.warnings || [],
    };
    const slug = (a.handle || a.name || a.id).replace(/^@/, '').replace(/[^\w-]+/g, '-').toLowerCase();
    driveCreateJson_(folder, `${day}_${slug}.json`, out);
    saved++;
  }
  console.log(`YouTube stats: saved ${saved} of ${accounts.length} channel file(s) for ${day}.`);
}
// Handy to run by hand from the editor.
function statsNow() { exportYouTubeStats(); }

// Drive through Apps Script's built-in DriveApp: unlike the Drive REST API it needs no API switched on in the
// script's Google Cloud project (the REST call got 403 there).
function statsFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('stats_folder_id');
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f.getId(); } catch (e) { /* gone: make a new one */ }
  }
  let folder;
  try { folder = DriveApp.createFolder('YouTube stats'); }
  catch (e) { throw new Error('Could not create the Drive folder: ' + e.message); }
  props.setProperty('stats_folder_id', folder.getId());
  return folder.getId();
}

function driveCreateJson_(folderId, name, obj) {
  try {
    DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(JSON.stringify(obj, null, 1), 'application/json', name));
  } catch (e) { throw new Error('Drive upload failed for ' + name + ': ' + e.message); }
}

function driveFetch_(url, opts) {
  return UrlFetchApp.fetch(url, Object.assign({ muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }, opts || {}));
}

// Firestore REST helpers (read as this Google account, like githubToken_()).
function fsUrl_(path) {
  return `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${path}`;
}
function fsGet_(path) {
  const r = driveFetch_(fsUrl_(path));
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Firestore read failed (' + path + '): ' + r.getResponseCode());
  return fsDoc_(JSON.parse(r.getContentText()));
}
function fsList_(collection) {
  const out = [];
  let token = '';
  do {
    const r = driveFetch_(fsUrl_(collection) + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    if (r.getResponseCode() !== 200) throw new Error('Firestore list failed (' + collection + '): ' + r.getResponseCode());
    const j = JSON.parse(r.getContentText());
    for (const d of j.documents || []) out.push(Object.assign({ id: d.name.split('/').pop() }, fsDoc_(d)));
    token = j.nextPageToken || '';
  } while (token);
  return out;
}
function fsDoc_(d) {
  const o = {};
  for (const [k, v] of Object.entries(d.fields || {})) o[k] = fsVal_(v);
  return o;
}
function fsVal_(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsVal_);
  if ('mapValue' in v) return fsDoc_(v.mapValue);
  return null;
}

/* ───────────── Self-update from GitHub ─────────────
 * The repo is public, so the files are read without a token. Only appscript/Code.gs and
 * appscript/appsscript.json on main are copied; any other file in the project is kept as it is.
 * If a new appsscript.json asks for a new permission, Google pauses the triggers until setup() is run
 * again and the permission allowed (Google's own rule, nothing here can skip it).
 */
const SELF_UPDATE_EVERY_MS = 10 * 60000;

function selfUpdate_(props, force) {
  if (!force && Date.now() - Number(props.getProperty('selfUpdateAt') || 0) < SELF_UPDATE_EVERY_MS) return;
  props.setProperty('selfUpdateAt', String(Date.now()));
  const commits = UrlFetchApp.fetch(`https://api.github.com/repos/${OWNER}/${REPO}/commits?sha=main&path=appscript&per_page=1`,
    { muteHttpExceptions: true, headers: { Accept: 'application/vnd.github+json' } });
  if (commits.getResponseCode() !== 200) throw new Error('GitHub commits ' + commits.getResponseCode());
  const sha = JSON.parse(commits.getContentText())[0]?.sha;
  if (!sha || sha === props.getProperty('selfUpdateSha')) return;

  const raw = f => {
    const r = UrlFetchApp.fetch(`https://raw.githubusercontent.com/${OWNER}/${REPO}/${sha}/appscript/${f}`, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('GitHub file ' + f + ' ' + r.getResponseCode());
    return r.getContentText();
  };
  const code = raw('Code.gs'), manifest = raw('appsscript.json');
  JSON.parse(manifest);   // never install a broken manifest
  // Never install code that would stop the clock or this updater.
  if (!/function tick\(/.test(code) || !/function selfUpdate_\(/.test(code)) throw new Error('New Code.gs lacks tick() or selfUpdate_(), not installed');

  const current = scriptContent_();
  const files = current.files.map(f => {
    if (f.type === 'SERVER_JS' && f.name === 'Code') return { name: f.name, type: f.type, source: code };
    if (f.type === 'JSON' && f.name === 'appsscript') return { name: f.name, type: f.type, source: manifest };
    return { name: f.name, type: f.type, source: f.source };
  });
  if (!files.some(f => f.name === 'Code')) files.push({ name: 'Code', type: 'SERVER_JS', source: code });
  const changed = files.some((f, i) => !current.files[i] || current.files[i].source !== f.source) || files.length !== current.files.length;
  if (changed) {
    const res = UrlFetchApp.fetch(`https://script.googleapis.com/v1/projects/${ScriptApp.getScriptId()}/content`, {
      method: 'put', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ files }),
    });
    if (res.getResponseCode() !== 200) throw new Error('Apps Script API update ' + res.getResponseCode() + ': ' + apiError_(res));
    console.log('Self-update: installed appscript/ from GitHub commit ' + sha.slice(0, 7));
  }
  props.setProperty('selfUpdateSha', sha);
}

function scriptContent_() {
  const res = UrlFetchApp.fetch(`https://script.googleapis.com/v1/projects/${ScriptApp.getScriptId()}/content`,
    { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  if (res.getResponseCode() !== 200) throw new Error('Apps Script API not reachable (' + res.getResponseCode() + ': ' +
    apiError_(res) + '). Check "Google Apps Script API" is on at https://script.google.com/home/usersettings.');
  return JSON.parse(res.getContentText());
}

/** Run by hand to pull the latest appscript/ from GitHub right now. */
function updateNow() { selfUpdate_(PropertiesService.getScriptProperties(), true); }

/** Google's own error text from a REST reply, so the log says what to fix (e.g. an API not enabled). */
function apiError_(res) {
  try { return JSON.parse(res.getContentText()).error.message.slice(0, 300); }
  catch (e) { return res.getContentText().slice(0, 300); }
}
