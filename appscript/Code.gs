/**
 * Shivallix clock (Google Apps Script, account prajapatijay644@gmail.com).
 *
 * GitHub's own schedule can start hours late, so this script is the clock: a trigger runs tick() every
 * minute, and at each slot it starts a GitHub job (workflow_dispatch starts within about a minute):
 *   - "Auto-post Shivallix content" at the three posting times,
 *   - "Morning lead finder" at 7:00 am India time.
 * Each job decides itself what is due and never does the same work twice in a day, so the second start
 * 20 minutes later is a safe retry: it only picks up what the first start missed.
 *
 * The GitHub token is NOT stored here: it is read at run time from Firestore social_config/github
 * (the same token the social dashboard's "Sync now" button uses), as this Google account.
 *
 * Setup (once): run setup() from the editor and allow the permissions. It creates the 1-minute trigger.
 */
const PROJECT = 'shivallix-agency-web';
const OWNER = 'Jay-develops', REPO = 'shivallix-social';
// Start times in UTC. Each job is started at its time and again 20 minutes later.
const JOBS = [
  // Posts (the times match content/queue.json): India 14:00 UTC = 7:30 pm IST, US 00:30 UTC = 6:00 am IST,
  // midday 07:30 UTC = 1:00 pm IST.
  { name: 'auto-post', workflow: 'autopost.yml', tag: '', slots: [{ h: 14, m: 1 }, { h: 14, m: 21 }, { h: 0, m: 31 }, { h: 0, m: 51 }, { h: 7, m: 31 }, { h: 7, m: 51 }] },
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

/** Run once: replaces any old trigger with one that runs tick() every minute. */
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  githubToken_();   // checks Firestore access now, so a problem shows up during setup
  statsFolder_();   // asks for the Drive permission now and creates the "YouTube stats" folder
  console.log('Clock set: tick() every minute. Start times (UTC): ' + JOBS.map(j => j.name + ' ' + j.slots.map(s => s.h + ':' + String(s.m).padStart(2, '0')).join(', ')).join(' · '));
}

/* ───────────── Daily YouTube stats → Google Drive ─────────────
 * Copies what the 4-hourly dashboard sync already saved in Firestore (social_metrics) into one dated
 * JSON file per YouTube channel, in the Drive folder "YouTube stats" of this Google account, so Claude
 * can read the numbers there. Uses no GitHub minutes and no new YouTube permission.
 * Drive access is "drive.file": this script can only see the files and folder it made itself.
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

function statsFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('stats_folder_id');
  if (id) {
    const r = driveFetch_('https://www.googleapis.com/drive/v3/files/' + id + '?fields=id,trashed');
    if (r.getResponseCode() === 200 && !JSON.parse(r.getContentText()).trashed) return id;
  }
  const r = driveFetch_('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: 'YouTube stats', mimeType: 'application/vnd.google-apps.folder' }),
  });
  if (r.getResponseCode() !== 200) throw new Error('Could not create the Drive folder: ' + r.getResponseCode());
  const newId = JSON.parse(r.getContentText()).id;
  props.setProperty('stats_folder_id', newId);
  return newId;
}

function driveCreateJson_(folderId, name, obj) {
  const boundary = 'ytstats' + Date.now();
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name, parents: [folderId], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify(obj, null, 1) + `\r\n--${boundary}--`;
  const r = driveFetch_('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: body,
  });
  if (r.getResponseCode() !== 200) throw new Error('Drive upload failed for ' + name + ': ' + r.getResponseCode());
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
