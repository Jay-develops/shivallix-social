// Posts the next Shivallix carousel / reel to Instagram (@shivallix) and the Shivallix Facebook Page.
// Runs in GitHub Actions (.github/workflows/autopost.yml) twice a day: India evening and US evening.
//
// What to post comes from content/queue.json in this repo (made by marketing/instagram, see content/README.md):
//   [{ id, market: 'IN'|'US', format: 'carousel'|'reel'|'story', at: ISO time, caption, slides: [path...] | video, cover }]
// song: { id, title, artist } on a reel adds that song on Instagram (sync/songs.mjs lists them); our own music in the file is turned down.
// Facebook gets the file as it is. A story is one picture or one video, without a caption, and has its own turn in a run.
// Image URLs are this repo's public raw.githubusercontent.com files; reel videos are uploaded as bytes.
//
// Other brands: an item with brand 'curiositypop' or 'ekthabharat' goes only to that brand's own Instagram account
// and the Facebook Page linked to it (BRANDS below). No brand = Shivallix. Those items come from D:/shivallix/studio,
// which queues a video only after Jay has approved it. Switch one off with settings/autopost.brands.<brand>.enabled = false.
//
// Safety:
// - Jay sees everything first (his rule, 8 Dec 2026): a post without a valid `ok` stamp (ok.mjs) is never posted, not even with ONLY_ID.
// - Shivallix items go ONLY to the two accounts in Firestore settings/autopost (igId, fbPageId). With autopost.enabled not true, it only says what it would post.
// - Each post is recorded in social_autopost/{postId} per platform BEFORE the publish call, so a crash or a
//   re-run can never post the same thing twice (a failed publish is not retried; it is shown in the panel).
// - At most one post per brand per run (a late one goes first, the next run 20 minutes later takes the other), and nothing older than 36 hours (a stopped schedule doesn't flood).
// - Logs show post ids and counts only (the repo is public). Tokens never leave Firestore / the request body.
//
// Upload check: node autopost.mjs --check  hands the posts named in check.json to Instagram and stops before publishing
// (an upload that is not published disappears by itself after a day). It writes nothing to Firestore.
// Local check without Firestore or Meta: node autopost.mjs --dry  (lists what is due now)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { approved } from './ok.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;
const RAW = process.env.RAW_BASE || 'https://raw.githubusercontent.com/Jay-develops/shivallix-social/main/';
const DRY = process.argv.includes('--dry');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7) || (process.env.ONLY_ID || '').trim();   // post one queue id now
const MAX_AGE_H = 36;
// Jay's rule: posts never show prices. A caption with an amount is refused (the slides are checked by hand).
const PRICE = /[₹$]\s?\d|\b(?:rs\.?|inr|usd)\s?\d|\d\s?(?:rs|inr|usd|rupees|dollars)\b/i;
const BRANDS = { curiositypop: '@curiositypoptv', ekthabharat: '@ekthabharat' };
const brandOf = p => p.brand || 'shivallix';
const turnOf = p => brandOf(p) + (p.format === 'story' ? ' story' : '');   // a post and a story may go out in the same run
const sleep = ms => new Promise(r => setTimeout(r, ms));

const queue = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/queue.json'), 'utf8'));
const now = Date.now();
const due = queue.filter(p => ONLY ? p.id === ONLY
  : Date.parse(p.at) <= now && Date.parse(p.at) > now - MAX_AGE_H * 3600e3);

/* ---------------- Graph helpers (token in the POST body / header, never in a logged URL) ---------------- */

async function call(method, url, params = {}, token, headers = {}, body) {
  const init = { method, headers: { ...headers } };
  if (body) init.body = body;
  else if (method === 'POST') {
    const f = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v != null) f.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    if (token) f.set('access_token', token);
    init.body = f;
  } else {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
    url = u;
    if (token) init.headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, init);
  const text = await res.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text.slice(0, 200) }; }
  if (!res.ok || j.error) {
    const e = j.error || {};
    const d = j.debug_info || {};
    const where = new URL(String(url)).host;                // host only: no ids or tokens in logs
    throw new Error(`${res.status} ${e.error_user_msg || e.message || d.message || j.raw || res.statusText}${e.code ? ` (code ${e.code}/${e.error_subcode || ''})` : ''}${d.type ? ` (${d.type})` : ''} at ${where}`.slice(0, 300));
  }
  return j;
}
const gget = (p, params, token) => call('GET', G + p, params, token);
const gpost = (p, params, token) => call('POST', G + p, params, token);

/** Wait for an Instagram container to finish processing (images: seconds, reels: up to ~5 minutes). */
async function igReady(id, token, maxS) {
  for (let s = 0; s < maxS; s += 5) {
    const r = await gget(`/${id}`, { fields: 'status_code,status' }, token);
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error(`Instagram processing ${r.status_code}: ${r.status || ''}`.slice(0, 200));
    await sleep(5000);
  }
  throw new Error('Instagram processing timed out');
}

const url = rel => RAW + rel.replace(/^\/+/, '');
const file = rel => fs.readFileSync(path.join(ROOT, rel));

/* ---------------- Instagram ---------------- */

async function igCarousel(p, ig, token, mark) {
  const kids = [];
  for (const s of p.slides) kids.push((await gpost(`/${ig}/media`, { image_url: url(s), is_carousel_item: true }, token)).id);
  for (const k of kids) await igReady(k, token, 120);
  const box = await gpost(`/${ig}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: p.caption }, token);
  await igReady(box.id, token, 120);
  await mark();                                             // from here on, never again for this post
  return (await gpost(`/${ig}/media_publish`, { creation_id: box.id }, token)).id;
}

async function igSingle(p, ig, token, mark) {
  const box = await gpost(`/${ig}/media`, { image_url: url(p.slides[0]), caption: p.caption }, token);
  await igReady(box.id, token, 120);
  await mark();
  return (await gpost(`/${ig}/media_publish`, { creation_id: box.id }, token)).id;
}

async function igReel(p, ig, token, mark) {
  const bytes = file(p.video), story = p.format === 'story';
  const what = story ? { media_type: 'STORIES' } : {
    media_type: 'REELS', caption: p.caption, share_to_feed: true, ...(p.cover ? { cover_url: url(p.cover) } : {}),
    ...(p.song ? { audio_configuration: { audio_id: p.song.id, audio_volume: 100, video_volume: 1 } } : {}),
  };
  const box = await gpost(`/${ig}/media`, { ...what, upload_type: 'resumable' }, token);
  const up = box.uri || `https://rupload.facebook.com/ig-api-upload/${VER}/${box.id}`;
  let id = box.id;
  try {
    await call('POST', up, {}, null, { Authorization: `OAuth ${token}`, offset: '0', file_size: String(bytes.length) }, bytes);
  } catch (e1) {
    // 9 Dec 2026: Ek Tha Bharat's reel got "ProcessingFailedError" on the byte upload (Shivallix's went fine).
    // Then let Instagram fetch the same public file itself: first on this container, else on a new video_url one.
    console.log(`  ${p.id} → ig byte upload refused (${String(e1.message).slice(0, 120)}), trying the file link`);
    try {
      await call('POST', up, {}, null, { Authorization: `OAuth ${token}`, file_url: url(p.video) });
    } catch (e2) {
      console.log(`  ${p.id} → ig file link refused (${String(e2.message).slice(0, 120)}), trying video_url`);
      id = (await gpost(`/${ig}/media`, { ...what, video_url: url(p.video) }, token)).id;
    }
  }
  await igReady(id, token, 600);
  await mark();
  return (await gpost(`/${ig}/media_publish`, { creation_id: id }, token)).id;
}

async function igStory(p, ig, token, mark) {
  if (p.video) return igReel(p, ig, token, mark);
  const box = await gpost(`/${ig}/media`, { media_type: 'STORIES', image_url: url(p.slides[0]) }, token);
  await igReady(box.id, token, 120);
  await mark();
  return (await gpost(`/${ig}/media_publish`, { creation_id: box.id }, token)).id;
}

/* ---------------- Facebook Page ---------------- */

async function fbPhotos(p, page, token, mark) {
  const ids = [];
  for (const s of p.slides) ids.push((await gpost(`/${page}/photos`, { url: url(s), published: false }, token)).id);
  await mark();
  const params = { message: p.caption };
  ids.forEach((id, i) => { params[`attached_media[${i}]`] = { media_fbid: id }; });
  return (await gpost(`/${page}/feed`, params, token)).id;
}

async function fbReel(p, page, token, mark) {
  const bytes = file(p.video);
  const start = await gpost(`/${page}/video_reels`, { upload_phase: 'start' }, token);
  await call('POST', start.upload_url || `https://rupload.facebook.com/video-upload/${VER}/${start.video_id}`, {}, null,
    { Authorization: `OAuth ${token}`, offset: '0', file_size: String(bytes.length) }, bytes);
  await mark();
  await gpost(`/${page}/video_reels`, { upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description: p.caption }, token);
  return start.video_id;
}

async function fbStory(p, page, token, mark) {
  if (!p.video) {
    const photo = await gpost(`/${page}/photos`, { url: url(p.slides[0]), published: false }, token);
    await mark();
    return (await gpost(`/${page}/photo_stories`, { photo_id: photo.id }, token)).post_id || photo.id;
  }
  const bytes = file(p.video);
  const start = await gpost(`/${page}/video_stories`, { upload_phase: 'start' }, token);
  await call('POST', start.upload_url, {}, null, { Authorization: `OAuth ${token}`, offset: '0', file_size: String(bytes.length) }, bytes);
  await mark();
  return (await gpost(`/${page}/video_stories`, { upload_phase: 'finish', video_id: start.video_id }, token)).post_id || start.video_id;
}

/* ---------------- run ---------------- */

if (DRY) {
  console.log(`Queue: ${queue.length} posts; due now: ${due.map(p => `${p.id} (${p.market} ${p.format})`).join(', ') || 'none'}`);
  console.log(`Jay said yes to: ${queue.filter(p => approved(p, ROOT)).map(p => p.id).join(', ') || 'none'}`);
  for (const p of queue) {
    const files = p.video ? [p.video, p.cover].filter(Boolean) : p.slides;
    const missing = files.filter(f => !fs.existsSync(path.join(ROOT, f)));
    if (missing.length) console.log(`  ${p.id}: MISSING ${missing.join(', ')}`);
    if ((p.caption || '').length > 2200) console.log(`  ${p.id}: caption too long`);
    if (brandOf(p) !== 'shivallix' && !BRANDS[brandOf(p)]) console.log(`  ${p.id}: UNKNOWN BRAND ${p.brand}`);
    if (PRICE.test(p.caption || '') || PRICE.test(p.title || '')) console.log(`  ${p.id}: HAS A PRICE (not allowed)`);
    if (p.format === 'carousel' && (p.slides.length < 2 || p.slides.length > 10)) console.log(`  ${p.id}: needs 2-10 slides`);
  }
  process.exit(0);
}

if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret.'); process.exit(1); }
const admin = (await import('firebase-admin')).default;
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });
const { FieldValue } = admin.firestore;

const cfgRef = db.doc('settings/autopost');
const cfg = (await cfgRef.get()).data() || {};

// First run after Shivallix is connected: find its two accounts by their exact name / handle and save them.
if (!cfg.igId || !cfg.fbPageId) {
  const acc = (await db.collection('social_accounts').get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const ig = acc.find(a => a.platform === 'instagram' && String(a.handle).toLowerCase() === '@shivallix');
  const fb = acc.find(a => a.platform === 'facebook' && /^shivallix$/i.test(String(a.name).trim()));
  if (ig && !cfg.igId) cfg.igId = ig.externalId;
  if (fb && !cfg.fbPageId) cfg.fbPageId = fb.externalId;
  await cfgRef.set({ igId: cfg.igId || '', fbPageId: cfg.fbPageId || '', enabled: cfg.enabled === true }, { merge: true });
}
const tokenOf = async key => (await db.doc(`social_private/${key}`).get()).data()?.pageToken || '';
const targets = [];
if (cfg.igId) targets.push({ k: 'ig', token: await tokenOf(`ig_${cfg.igId}`), id: cfg.igId });
if (cfg.fbPageId) targets.push({ k: 'fb', token: await tokenOf(`fb_${cfg.fbPageId}`), id: cfg.fbPageId });

if (process.argv.includes('--check')) {
  const t = targets.find(x => x.k === 'ig' && x.token); if (!t) { console.error('Instagram is not connected.'); process.exit(1); }
  const STOP = 'stopped before publishing'; let bad = 0;
  for (const id of JSON.parse(fs.readFileSync(path.join(HERE, 'check.json'), 'utf8')).ids) {
    const p = queue.find(x => x.id === id); if (!p) { bad++; console.log(`  ${id}: not in the queue`); continue; }
    const stop = () => { throw new Error(STOP); };
    try { await (p.format === 'story' ? igStory : p.format === 'reel' ? igReel : p.slides.length > 1 ? igCarousel : igSingle)(p, t.id, t.token, stop); }
    catch (e) { if (e.message === STOP) console.log(`  ${id}: Instagram accepts it`); else { bad++; console.log(`  ${id}: REFUSED ${e.message}`); } }
  }
  process.exit(bad ? 1 : 0);
}

const targetsOf = { shivallix: targets };
const brandNotes = [];
for (const b of new Set(due.map(brandOf))) {
  if (b === 'shivallix') continue;
  targetsOf[b] = [];
  if (!BRANDS[b]) { brandNotes.push(`${b}: unknown brand.`); continue; }
  if (cfg.brands?.[b]?.enabled === false) { brandNotes.push(`${b}: switched off.`); continue; }
  const hit = (await db.collection('social_accounts').where('platform', '==', 'instagram').get()).docs.map(d => d.data())
    .find(x => String(x.handle).toLowerCase() === BRANDS[b]);
  if (!hit) { brandNotes.push(`${b}: Instagram account is not connected.`); continue; }
  targetsOf[b].push({ k: 'ig', token: await tokenOf(`ig_${hit.externalId}`), id: hit.externalId });
  if (hit.pageId) targetsOf[b].push({ k: 'fb', token: await tokenOf(`fb_${hit.pageId}`), id: hit.pageId });
}

const run = { at: new Date().toISOString(), due: due.length, posted: 0, failed: 0, skipped: 0, notes: brandNotes };
if (!targets.some(t => t.token)) run.notes.push('Shivallix is not connected yet (social.shivallix.in → Connect Facebook & Instagram).');
if (cfg.enabled !== true) run.notes.push('Auto-posting is off (settings/autopost.enabled), nothing was posted.');

const doneBrand = new Set();
// Jay, 20 Dec 2026: India posts only between 9 am and 10 pm India time (a 6 am post went out). A manual ONLY run is not held.
const istMin = (new Date().getUTCHours() * 60 + new Date().getUTCMinutes() + 330) % 1440, awake = istMin >= 540 && istMin <= 1320;
for (const p of due) {
  if (!awake && !ONLY && (p.market || 'IN') === 'IN') { run.skipped++; run.notes.push(`${p.id} waits: outside 9 am to 10 pm India time.`); continue; }
  if (!approved(p, ROOT)) { run.skipped++; run.notes.push(`${p.id} held: waiting for approval.`); continue; }
  if (doneBrand.has(turnOf(p)) && !ONLY) { run.skipped++; continue; }
  if (PRICE.test(p.caption || '')) { run.skipped++; run.notes.push(`${p.id} skipped: caption shows a price.`); continue; }
  const ref = db.doc(`social_autopost/${p.id}`);
  const st = (await ref.get()).data() || {};
  let any = false;
  for (const t of targetsOf[brandOf(p)]) {
    if (!t.token || cfg.enabled !== true) continue;
    const prev = st[t.k] || {};
    if (prev.publishing || prev.postId) continue;          // started or done before: never post twice
    if ((prev.tries || 0) >= 3 && !ONLY) continue;          // a hand-started run (ONLY_ID) may try again
    const mark = () => ref.set({ [t.k]: { publishing: true, at: new Date().toISOString() } }, { merge: true });
    try {
      const fn = p.format === 'story' ? (t.k === 'ig' ? igStory : fbStory) : t.k === 'ig' ? (p.format === 'reel' ? igReel : p.slides.length > 1 ? igCarousel : igSingle) : (p.format === 'reel' ? fbReel : fbPhotos);
      const postId = await fn(p, t.id, t.token, mark);
      let link = '';
      if (t.k === 'ig') { try { link = (await gget(`/${postId}`, { fields: 'permalink' }, t.token)).permalink || ''; } catch { /* fine */ } }
      await ref.set({ id: p.id, market: p.market, format: p.format, [t.k]: { postId, link, publishing: false, at: new Date().toISOString() }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      run.posted++; any = true;
      console.log(`  ${p.id} → ${t.k} posted`);
    } catch (e) {
      const cur = (await ref.get()).data()?.[t.k] || {};
      await ref.set({ id: p.id, market: p.market, format: p.format, [t.k]: { ...cur, error: String(e.message).slice(0, 300), tries: (prev.tries || 0) + 1, at: new Date().toISOString() }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      run.failed++;
      console.log(`  ${p.id} → ${t.k} FAILED: ${String(e.message).slice(0, 160)}`);
    }
  }
  if (any) doneBrand.add(turnOf(p));
}

await db.doc('social_autopost/_status').set({ ...run, left: queue.filter(p => Date.parse(p.at) > now).length, updatedAt: FieldValue.serverTimestamp() });
console.log(`Auto-post: ${run.due} due, ${run.posted} posted, ${run.failed} failed. ${run.notes.join(' ')}`);
if (run.failed) process.exitCode = 1;
