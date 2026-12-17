// Lists the songs Instagram lets our posting system put on a Shivallix reel (Instagram Audio API, GET /ig_audio).
// Read only: it never creates, changes or posts anything. Searches are in songs.json; pushing a change there runs it again
// (.github/workflows/songs.yml). The repo and its logs are public: print only song details, never tokens, account ids or file links.
import fs from 'node:fs';
import admin from 'firebase-admin';

const { searches } = JSON.parse(fs.readFileSync(new URL('./songs.json', import.meta.url), 'utf8'));
const G = `https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v23.0'}`;

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const ig = (await db.doc('settings/autopost').get()).data()?.igId;
const token = ig && (await db.doc(`social_private/ig_${ig}`).get()).data()?.pageToken;
if (!token) { console.error('Shivallix is not connected.'); process.exit(1); }

const clean = s => String(s).replaceAll(token, '***').replaceAll(String(ig), '***').slice(0, 300);
const SECRETISH = /url|uri|user|token|owner/i;           // expiring links and account details stay out of the log

// also on the run's own page, easier to read than the log
const out = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n\n'); };

let ok = 0;
for (const q of searches) {
  const u = new URL(`${G}/ig_audio`);
  u.searchParams.set('audio_type', 'music');
  u.searchParams.set('user_id', ig);
  if (q) u.searchParams.set('search_query', q);
  try {
    const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (j.error) throw new Error(`${r.status} ${j.error.message} (code ${j.error.code}/${j.error.error_subcode || ''})`);
    const list = [j.audio, j.data, j].find(Array.isArray) || [];
    ok++;
    out(`\n== ${q || 'TRENDING'}: ${list.length}${list.length ? '' : ` (answer has: ${Object.keys(j).join(', ')})`}`);
    for (const a of list) out('  ' + clean(JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k, v]) => !SECRETISH.test(k) && v !== null && typeof v !== 'object')))));
  } catch (e) { out(`\n== ${q || 'TRENDING'}: REFUSED ${clean(e.message)}`); }
}
process.exit(ok ? 0 : 1);
