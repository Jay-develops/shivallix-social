// Runs inside GitHub Actions when someone presses "Sync now" (or connects an account).
//
// 1. Finishes any pending account connections (exchanges OAuth codes for tokens).
// 2. Pulls fresh numbers for every enabled account.
// 3. Writes them to Firestore, where the dashboard picks them up live.
//
// Tokens are stored in `social_private`, which the Firestore rules close to all
// browsers; only this job (admin access via the service account) can read it.

import admin from 'firebase-admin';
import { connectMeta, syncFacebook, syncInstagram } from './meta.mjs';
import { connectYouTube, syncYouTube } from './youtube.mjs';
import { short, mergeHistory, buildPeriods } from './util.mjs';

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error('Missing FIREBASE_SERVICE_ACCOUNT secret in the GitHub repo.');
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
// Platforms often leave a metric out (e.g. no shares yet); skip those fields instead of failing the write.
db.settings({ ignoreUndefinedProperties: true });
const { FieldValue } = admin.firestore;

const runUrl = process.env.GITHUB_RUN_ID
  ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
  : null;
const statusRef = db.doc('social_sync/status');
const setStatus = (data) => statusRef.set({ ...data, runUrl }, { merge: true });

/** 'YYYY-MM-DD' in India time (the dashboard's users are in IST). */
const istDate = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

const SYNCERS ={ facebook: syncFacebook, instagram: syncInstagram, youtube: syncYouTube };

async function processPending(warnings) {
  const pending = await db.collection('social_pending').orderBy('createdAt').get();
  const connected = [];
  for (const p of pending.docs) {
    const { type, code, redirectUri, createdBy } = p.data();
    try {
      await setStatus({ message: `Connecting ${type === 'meta' ? 'Facebook + Instagram' : 'YouTube'}…` });
      const accounts = type === 'meta' ? await connectMeta(code, redirectUri)
        : type === 'youtube' ? await connectYouTube(code, redirectUri)
          : [];
      if (accounts.ads) {
        await db.doc('social_private/ads_user').set({ ...accounts.ads, updatedAt: FieldValue.serverTimestamp() });
        await db.doc('social_sync/ads').set({ state: 'connected', message: 'Connected. The first numbers come in a minute.', at: Date.now() }, { merge: true });
        console.log('Ad account connected (read only).');
      }
      if (type === 'meta' && !accounts.length && !accounts.ads) {
        warnings.push('Facebook login worked but no Pages were shared. Reconnect and tick your Pages and Instagram accounts.');
      }
      for (const { secret, ...acct } of accounts) {
        const ref = db.collection('social_accounts').doc(acct.id);
        const existing = await ref.get();
        await ref.set({
          ...acct,
          enabled: existing.exists ? existing.data().enabled !== false : true,
          connectedBy: createdBy || null,
          connectedAt: existing.exists ? existing.data().connectedAt : FieldValue.serverTimestamp(),
          status: 'connected',
          error: null,
        }, { merge: true });
        await db.collection('social_private').doc(acct.id).set({ ...secret, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        connected.push(acct.id);
      }
      console.log(`Connected ${accounts.length} account(s) from ${type}.`);
    } catch (e) {
      console.error(`Connect ${type} failed:`, short(e));
      warnings.push(`Connecting ${type === 'meta' ? 'Facebook + Instagram' : 'YouTube'} failed: ${short(e)}`);
    } finally {
      await p.ref.delete(); // codes are single-use either way
    }
  }
  return connected;
}

async function syncAccount(doc, warnings) {
  const acct = { id: doc.id, ...doc.data() };
  const syncer = SYNCERS[acct.platform];
  if (!syncer) return false;
  const secretDoc = await db.collection('social_private').doc(acct.id).get();
  if (!secretDoc.exists) {
    await doc.ref.set({ status: 'error', error: 'Not connected — connect this account again.' }, { merge: true });
    return false;
  }
  try {
    const metricsRef = db.collection('social_metrics').doc(acct.id);
    const prev = (await metricsRef.get()).data() || {};
    const r = await syncer(acct, secretDoc.data(), prev);

    // Daily rows accumulate across syncs (fresh values win), so the dashboard can
    // filter any date range even after the platform stops reporting older days.
    const daily = mergeHistory(prev.daily, r.daily, 400);

    // Our own follower history: one point per India-time day (the latest sync of
    // the day wins), so day-by-day gains work even where the platform doesn't
    // report them (e.g. Instagram accounts under 100 followers).
    const today = istDate();
    const history = (prev.followersHistory || []).filter((h) => h.date !== today);
    if (typeof r.totals.followers === 'number') {
      history.push({ date: today, followers: r.totals.followers, at: new Date().toISOString() });
    }
    history.sort((x, y) => x.date.localeCompare(y.date));

    // Posts: refresh the ones we just fetched, keep older stored ones (up to 200 newest).
    const byId = new Map((prev.posts || prev.topPosts || []).map((p) => [p.id, p]));
    for (const p of r.posts) byId.set(p.id, p);
    const posts = [...byId.values()]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 200);

    await metricsRef.set({
      accountId: acct.id,
      platform: acct.platform,
      totals: r.totals,
      daily,
      periods: buildPeriods(daily, r.explicit),
      posts,
      followersHistory: history.slice(-400),
      ...(r.trafficSources ? { trafficSources28d: r.trafficSources } : {}),
      warnings: r.warnings,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const profile = Object.fromEntries(Object.entries(r.profile || {}).filter(([, v]) => v));
    await doc.ref.set({ ...profile, status: 'ok', error: null, lastSyncAt: FieldValue.serverTimestamp() }, { merge: true });
    for (const w of r.warnings) warnings.push(`${acct.name}: ${w}`);
    console.log(`✓ ${acct.platform} ${acct.name} (${daily.length} days, ${posts.length} posts, ${r.warnings.length} warnings)`);
    return true;
  } catch (e) {
    console.error(`✗ ${acct.platform} ${acct.name}:`, short(e));
    await doc.ref.set({ status: 'error', error: short(e), lastSyncAt: FieldValue.serverTimestamp() }, { merge: true });
    warnings.push(`${acct.name}: ${short(e)}`);
    return false;
  }
}

async function main() {
  const warnings = [];
  await setStatus({
    state: 'running', message: 'Syncing…', startedAt: FieldValue.serverTimestamp(),
    reason: process.env.SYNC_REASON || 'manual',
  });

  const newIds = await processPending(warnings);
  const connected = newIds.length;

  // A run started by a "Connect" button only syncs the accounts it just connected;
  // "Sync now" (or the schedule) syncs everything.
  const connectRun = String(process.env.SYNC_REASON || '').startsWith('connect');
  let accounts = (await db.collection('social_accounts').get()).docs.filter((d) => d.data().enabled !== false);
  if (connectRun) accounts = accounts.filter((d) => newIds.includes(d.id));
  let ok = 0;
  for (const [i, d] of accounts.entries()) {
    await setStatus({ message: `Syncing ${i + 1} of ${accounts.length}: ${d.data().name || d.id}…` });
    if (await syncAccount(d, warnings)) ok++;
  }

  const failed = accounts.length - ok;
  await setStatus({
    state: failed && !ok && accounts.length ? 'error' : 'done',
    message: accounts.length
      ? `${ok} of ${accounts.length} account${accounts.length === 1 ? '' : 's'} updated${connected ? `, ${connected} newly connected` : ''}`
      : connectRun ? 'Nothing new to connect (already handled by the previous run)' : 'No accounts connected yet',
    warnings: warnings.slice(0, 20),
    finishedAt: FieldValue.serverTimestamp(),
  });
  console.log(`Done: ${ok}/${accounts.length} synced, ${warnings.length} warnings.`);
}

main().catch(async (e) => {
  console.error(e);
  try {
    await setStatus({ state: 'error', message: short(e), finishedAt: FieldValue.serverTimestamp() });
  } catch { /* nothing more we can do */ }
  process.exit(1);
});
