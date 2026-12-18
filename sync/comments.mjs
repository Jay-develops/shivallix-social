// Answers comment words on Shivallix's Instagram posts with one private message (Jay, 18 Dec 2026: "dm them with text and link").
// Someone comments TRAIN (or CAR, PARROT, NIKAH, LINK ...) under any @shivallix post or reel, including the ones Jay posts from the app:
//   1. they get ONE private reply (Instagram allows exactly one per comment, within 7 days) with a short text and the maker link,
//   2. their comment gets a short public reply ("Sent you the link in DM").
// Runs every 10 minutes in GitHub Actions (.github/workflows/comments.yml); a push of this file runs it at once.
//
// Safety:
// - Each comment is written to Firestore social_dm/{commentId} BEFORE the message is sent, so a re-run never sends twice.
// - Never our own comments, never comments older than 7 days, at most MAX_RUN messages a run (a flood waits for the next run).
// - Off switch: Firestore settings/commentdm.enabled = false. With --dry it only lists what it would answer (nothing is sent or written).
// - The repo is public: logs show counts and words only, never names, comment text, ids or tokens.
// Permissions check: node comments.mjs --check  prints which permissions the Instagram connection has (names only).

const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;
const DRY = process.argv.includes('--dry'), CHECK = process.argv.includes('--check');
const DAYS = 7, MEDIA_DAYS = 45, MAX_RUN = 25;
/* Comment word → design shown first. Words are the ones the captions ask for (marketing/invites/post-from-app/HOW-TO-POST.txt). */
const WORDS = {
  train: { design: 'train', name: 'train' }, car: { design: 'car', name: 'vintage car' }, parrot: { design: 'parrot', name: 'parrot' },
  home: { design: 'home', name: 'family home' }, house: { design: 'home', name: 'family home' }, temple: { design: 'temple', name: 'temple' },
  box: { design: 'box', name: 'gift box' }, nikah: { design: 'garden', name: 'Nikah garden' }, boat: { design: 'boat', name: 'lake palace' },
  kite: { design: 'kite', name: 'kite festival' }, kites: { design: 'kite', name: 'kite festival' }, cinema: { design: 'cinema', name: 'old cinema' },
  cast: { name: 'wedding' }, link: { name: 'wedding' }, invite: { name: 'wedding' }, invitation: { name: 'wedding' }, sample: { name: 'wedding' },
  price: { name: 'wedding' }, details: { name: 'wedding' }, interested: { name: 'wedding' }, info: { name: 'wedding' },
  engagement: { event: 'engagement', name: 'engagement' }, anniversary: { event: 'anniversary', name: 'anniversary' },
  // Website posts (shivallix.in) ask for these: a different message, no invitation link.
  demo: { site: 'demo' }, website: { site: 'demo' }, check: { site: 'check' },
};
const SITE_TEXT = {
  demo: 'Thank you for asking for a free demo website. Please send us your business name and city here, and we will make one for you.\n\nYou can see our work at https://shivallix.in',
  check: 'Please send us your website link here and we will look at it for you.\n\nYou can also run the free speed and mobile check yourself: https://shivallix.in/free-website-check',
};
const PUBLIC_SITE = ['Sent you a DM 📩', 'Check your DMs 😊'];
const PUBLIC = ['Sent you the link in DM 📩', 'Check your DMs, the link is there 💌', 'Sent! Look in your messages 😊'];

/** The first word of WORDS in a comment, as a whole word ("Train 🚂", "train please" → train). */
const LOOSE = new Set(['check', 'home', 'house', 'box', 'car', 'info', 'star', 'website']); // everyday words: only in a short comment ("CHECK", "home please")
export function wordOf(text) {
  const all = String(text || '').toLowerCase().normalize('NFKC').split(/[^a-z]+/).filter(Boolean);
  for (const w of all) if (Object.hasOwn(WORDS, w) && (!LOOSE.has(w) || all.length <= 4)) return w;
  return '';
}
/** Jay, 18 Dec 2026: no name in the message, no design picked for them, one clean link; they choose on the website. */
export function messageFor(w) {
  if (WORDS[w].site) return `Hi! 😊 ${SITE_TEXT[WORDS[w].site]}\n\nAny question? Just reply here.`;
  return 'Hi! 😊 Here is the link to make your invitation:\nhttps://invite.shivallix.in\n\n'
    + 'Pick a design, put your own names, dates and functions in it and watch the preview for free. When you like it, you get the video for WhatsApp and Instagram in a few minutes.\n\n'
    + 'Any question? Just reply here.';
}

async function call(method, path, params = {}, token, json) {
  const url = new URL(path.startsWith('http') ? path : G + path);
  const init = { method, headers: { Authorization: `Bearer ${token}` } };
  if (json) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(json); }
  else if (method === 'POST') init.body = new URLSearchParams(params);
  else for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, init), j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) { const e = j.error || {}; throw new Error(`${res.status} ${e.message || res.statusText}${e.code ? ` (code ${e.code}/${e.error_subcode || ''})` : ''}`.slice(0, 220)); }
  return j;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) await main();

async function main() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret.'); process.exit(1); }
  const admin = (await import('firebase-admin')).default;
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const db = admin.firestore(); db.settings({ ignoreUndefinedProperties: true });
  const cfg = (await db.doc('settings/autopost').get()).data() || {}, dm = db.doc('settings/commentdm'), set = (await dm.get()).data() || {};
  const tokenOf = async key => (await db.doc(`social_private/${key}`).get()).data()?.pageToken || '';
  const ig = cfg.igId, page = cfg.fbPageId, token = ig && await tokenOf(`ig_${ig}`);
  if (!token) { console.log('Instagram is not connected.'); process.exit(1); }

  if (CHECK) {
    const id = process.env.META_APP_ID, secret = process.env.META_APP_SECRET;
    if (!id || !secret) { console.log('META_APP_ID / META_APP_SECRET missing, cannot read the permissions.'); process.exit(1); }
    const d = (await call('GET', '/debug_token', { input_token: token }, `${id}|${secret}`)).data || {};
    console.log(`Token valid: ${d.is_valid}, type: ${d.type}, expires: ${d.expires_at ? new Date(d.expires_at * 1000).toISOString().slice(0, 10) : 'never'}`);
    console.log('Permissions: ' + (d.scopes || []).sort().join(', '));
    for (const need of ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages', 'pages_messaging', 'pages_read_engagement'])
      console.log(`  ${need}: ${(d.scopes || []).includes(need) ? 'yes' : 'MISSING'}`);
    return;
  }
  if (set.enabled === false) { console.log('Comment replies are switched off (settings/commentdm.enabled).'); return; }

  const me = (await call('GET', `/${ig}`, { fields: 'username' }, token)).username || 'shivallix';
  const media = (await call('GET', `/${ig}/media`, { fields: 'id,timestamp,comments_count', limit: 30 }, token)).data || [];
  const since = Date.now() - DAYS * 864e5, recent = media.filter(m => m.comments_count > 0 && Date.parse(m.timestamp) > Date.now() - MEDIA_DAYS * 864e5);
  const seen = { comments: 0, words: 0, sent: 0, failed: 0, old: 0 }, byWord = {};
  let node = set.node || '';   // which id the messages endpoint wants: the Instagram account or the Facebook Page (Meta's docs say both)
  for (const m of recent) {
    const list = (await call('GET', `/${m.id}/comments`, { fields: 'id,text,timestamp,username', limit: 50 }, token)).data || [];
    for (const c of list) {
      seen.comments++;
      if (!c.username || c.username === me) continue;
      const w = wordOf(c.text); if (!w) continue; seen.words++;
      if (Date.parse(c.timestamp) < since) { seen.old++; continue; }
      const ref = db.doc(`social_dm/${c.id}`), old = (await ref.get()).data();
      if (old && (old.state !== 'failed' || (old.tries || 1) >= 5)) continue;   // sent (or being sent) before: never again; a failed one is tried up to 5 times
      if (seen.sent + seen.failed >= MAX_RUN) continue;
      byWord[w] = (byWord[w] || 0) + 1;
      if (DRY) continue;
      await ref.set({ word: w, media: m.id, at: new Date().toISOString(), state: 'sending', tries: (old?.tries || 0) + 1 }, { merge: true });
      try {
        const body = { recipient: { comment_id: c.id }, message: { text: messageFor(w) } };
        let r = null, err = null;
        for (const n of node ? [node] : [ig, page].filter(Boolean)) {
          try { r = await call('POST', `/${n}/messages`, {}, token, body); if (!node) { node = n; await dm.set({ node: n }, { merge: true }); } break; } catch (e) { err = e; }
        }
        if (!r) throw err || new Error('no messages endpoint');
        let pub = false; try { await call('POST', `/${c.id}/replies`, { message: (WORDS[w].site ? PUBLIC_SITE : PUBLIC)[seen.sent % (WORDS[w].site ? PUBLIC_SITE : PUBLIC).length] }, token); pub = true; } catch (e) { await ref.set({ publicError: String(e.message).slice(0, 200) }, { merge: true }); }
        await ref.set({ state: 'sent', public: pub, sentAt: new Date().toISOString() }, { merge: true }); seen.sent++;
      } catch (e) {
        if (/2534023|already has a reply/.test(e.message)) { // someone (Jay, or Instagram's own automation) already sent the one private reply: done
          await ref.set({ state: 'answered', error: String(e.message).slice(0, 200) }, { merge: true }); seen.answered = (seen.answered || 0) + 1; continue;
        }
        await ref.set({ state: 'failed', error: String(e.message).slice(0, 300) }, { merge: true }); seen.failed++;
        console.log(`  ${w}: FAILED ${String(e.message).slice(0, 160)}`);
      }
    }
  }
  await dm.set({ lastRun: new Date().toISOString(), lastSeen: seen }, { merge: true }).catch(() => {});
  console.log(`${DRY ? 'Dry run: ' : ''}${recent.length} posts with comments, ${seen.comments} comments, ${seen.words} with a word (${seen.old} older than ${DAYS} days); sent ${seen.sent}, already answered ${seen.answered || 0}, failed ${seen.failed}. Words: ${JSON.stringify(byWord)}`);
  if (seen.failed) process.exitCode = 1;
}
