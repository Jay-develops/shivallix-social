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
  console.log('Clock set: tick() every minute. Start times (UTC): ' + JOBS.map(j => j.name + ' ' + j.slots.map(s => s.h + ':' + String(s.m).padStart(2, '0')).join(', ')).join(' · '));
}
