/**
 * Shivallix auto-post clock (Google Apps Script, account prajapatijay644@gmail.com).
 *
 * GitHub's own schedule can start hours late, so this script is the clock: a trigger runs tick() every
 * minute, and at each posting slot it starts the GitHub job "Auto-post Shivallix content"
 * (workflow_dispatch starts within about a minute). The job itself decides what is due and never posts
 * the same thing twice, so starting it twice (the retry 20 minutes later) is safe.
 *
 * The GitHub token is NOT stored here: it is read at run time from Firestore social_config/github
 * (the same token the social dashboard's "Sync now" button uses), as this Google account.
 *
 * Setup (once): run setup() from the editor and allow the permissions. It creates the 1-minute trigger.
 */
const PROJECT = 'shivallix-agency-web';
const OWNER = 'Jay-develops', REPO = 'shivallix-social', WORKFLOW = 'autopost.yml';
// Slots in UTC (they match content/queue.json): India 14:00 UTC = 7:30 pm IST, US 00:30 UTC = 6:00 am IST.
// Each slot starts the job 1 minute after, and again 20 minutes after as a safety retry.
const SLOTS = [{ h: 14, m: 1 }, { h: 14, m: 21 }, { h: 0, m: 31 }, { h: 0, m: 51 }];

function tick() {
  const now = new Date();
  const props = PropertiesService.getScriptProperties();
  for (const s of SLOTS) {
    const at = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), s.h, s.m);
    const key = 'done_' + new Date(at).toISOString().slice(0, 16);
    // due in the last 10 minutes and not started yet
    if (now.getTime() >= at && now.getTime() - at < 10 * 60000 && !props.getProperty(key)) {
      props.setProperty(key, '1');
      startJob_('clock ' + key.slice(5));
    }
  }
  cleanup_(props);
}

/** Start the GitHub posting job now (also handy to run by hand from the editor). */
function startJob_(why) {
  const tok = githubToken_();
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify({ ref: 'main' }),
  });
  const ok = res.getResponseCode() === 204;
  console.log(`${why}: GitHub job ${ok ? 'started' : 'NOT started (' + res.getResponseCode() + ')'}`);
  if (!ok) throw new Error('GitHub did not start the job: ' + res.getResponseCode());
}
function postNow() { startJob_('by hand'); }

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
  for (const k of props.getKeys()) if (k.startsWith('done_') && Date.parse(k.slice(5) + ':00Z') < old) props.deleteProperty(k);
}

/** Run once: replaces any old trigger with one that runs tick() every minute. */
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  githubToken_();   // checks Firestore access now, so a problem shows up during setup
  console.log('Clock set: tick() every minute. Slots (UTC): ' + SLOTS.map(s => s.h + ':' + String(s.m).padStart(2, '0')).join(', '));
}
