// Instagram comment words → one DM with the invitation link. Since 18 Dec 2026 (Jay: "run it every 2 minute") the replies are sent by the
// Cloudflare worker sx-orders (D:/shivallix/products-worker/src/comments.js): every 2 minutes, and at once through Meta's webhook.
// This job only hands that worker the Instagram key (the Page token kept in Firestore, which the worker cannot read). The worker keeps it
// only if Instagram says it belongs to @shivallix or @invite.shivallix (since 23 Dec 2026), and connects the Page to Meta's comment pings. Runs every hour (a reconnect gives a
// new key) and when this file is pushed.
// Permissions check: node comments.mjs --check  prints which permissions the Instagram connection has (names only).
// The repo is public: logs show only ok / refused, never the key.

const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;
const CHECK = process.argv.includes('--check');
const WORKER = 'https://sx-orders.products-worker.workers.dev';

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

async function main() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret.'); process.exit(1); }
  const admin = (await import('firebase-admin')).default;
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const db = admin.firestore();
  const cfg = (await db.doc('settings/autopost').get()).data() || {};
  const token = cfg.igId && (await db.doc(`social_private/ig_${cfg.igId}`).get()).data()?.pageToken;
  if (!token) { console.log('Instagram is not connected.'); process.exit(1); }
  if (CHECK) {
    const id = process.env.META_APP_ID, secret = process.env.META_APP_SECRET;
    if (!id || !secret) { console.log('META_APP_ID / META_APP_SECRET missing, cannot read the permissions.'); process.exit(1); }
    const d = (await call('GET', '/debug_token', { input_token: token }, `${id}|${secret}`)).data || {};
    console.log(`Token valid: ${d.is_valid}, type: ${d.type}, expires: ${d.expires_at ? new Date(d.expires_at * 1000).toISOString().slice(0, 10) : 'never'}`);
    console.log('Permissions: ' + (d.scopes || []).sort().join(', '));
    return;
  }
  const hand = async (name, key) => {
    const r = await fetch(WORKER + '/dm/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: key }) });
    console.log(`${name}: ${r.ok ? 'the comment replier has the Instagram key.' : `the comment replier refused the key (${r.status}).`}`);
    if (!r.ok) process.exitCode = 1;
  };
  await hand('@shivallix', token);
  // The invitation shop's own Instagram, found by its handle like in autopost.mjs.
  const shop = (await db.collection('social_accounts').where('platform', '==', 'instagram').get()).docs.map(d => d.data()).find(a => String(a.handle).toLowerCase() === '@invite.shivallix');
  const key = shop && (await db.doc(`social_private/ig_${shop.externalId}`).get()).data()?.pageToken;
  if (key) await hand('@invite.shivallix', key); else console.log('@invite.shivallix: not connected yet.');
  const st = await (await fetch(WORKER + '/dm/status')).json().catch(() => ({})); console.log('Last check by the worker:', JSON.stringify(st.last || null), JSON.stringify(st.invite || null));
}
await main();
