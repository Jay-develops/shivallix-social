// Posts the next Shivallix carousel / reel to Instagram (@shivallix) and the Shivallix Facebook Page.
// Runs in GitHub Actions (.github/workflows/autopost.yml), started every half hour from 9 am to 10 pm India time by appscript/Code.gs.
//
// What to post comes from content/queue.json in this repo (made by marketing/instagram, see content/README.md):
//   [{ id, market: 'IN'|'US', format: 'carousel'|'reel'|'story', at: ISO time, caption, slides: [path...] | video, cover }]
// song: { id, title, artist } on a reel adds that song on Instagram (sync/songs.mjs lists them); our own music in the file is turned down.
// Facebook gets the file as it is. A story is one picture or one video, without a caption, and has its own turn in a run.
// fb: { caption, video } gives Facebook its own text and film (24 Dec 2026: a link in a text can be tapped there, a comment word works only on Instagram).
// fb: false keeps a post on Instagram only, ig: false keeps it on Facebook only (31 Dec 2026: films that run as Instagram trials).
// set: 'name' on stories: all due stories of one set go out in the same run, in order (24 Dec 2026, for the highlights). When one fails, the rest waits for the next run.
// Image URLs are this repo's public raw.githubusercontent.com files; reel videos are uploaded as bytes.
//
// Other brands: an item with brand 'curiositypop', 'ekthabharat' or 'invite' (the invitation shop) goes only to that brand's own Instagram account
// and the Facebook Page linked to it (BRANDS below). No brand = Shivallix. Those items come from D:/shivallix/studio,
// which queues a video only after Jay has approved it. Switch one off with settings/autopost.brands.<brand>.enabled = false.
//
// Safety:
// - Jay sees everything first (his rule, 8 Dec 2026): a post without a valid `ok` stamp (ok.mjs) is never posted, not even with ONLY_ID.
// - Nothing about invitations goes out on the Shivallix page any more, whoever queues it (Jay, 24 Dec 2026): the shop has its own page, brand 'invite'.
// - Shivallix items go ONLY to the two accounts in Firestore settings/autopost (igId, fbPageId). With autopost.enabled not true, it only says what it would post.
// - Each post is recorded in social_autopost/{postId} per platform BEFORE the publish call, so a crash or a
//   re-run can never post the same thing twice (a failed publish is not retried; it is shown in the panel).
// - At most one post per brand per run (a late one goes first, the next run half an hour later takes the other), and nothing older than 36 hours
//   (a stopped schedule doesn't flood). An approved post that got too old without going out is named once and that run ends as failed, so GitHub mails it.
// - Nothing goes out between 10 pm and 9 am India time, whatever the market (Jay's rule); only a hand-started run (ONLY_ID) may.
// - Logs show post ids and counts only (the repo is public). Tokens never leave Firestore / the request body.
//
// Upload check: node autopost.mjs --check  hands the posts named in check.json to Instagram and stops before publishing
// (an upload that is not published disappears by itself after a day). With "brand" there, on that brand's account. It writes nothing to Firestore.
// Local check without Firestore or Meta: node autopost.mjs --dry  (lists what is due now). Tests with stand-ins: node autopost.test.mjs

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
// The invitation shop has fixed prices, and Jay approved its texts with the price in them (24 Dec 2026). Every other brand keeps the rule.
const priced = p => (p.brand || 'shivallix') !== 'invite' && [p.caption, p.title, p.fb?.caption].some(s => PRICE.test(s || ''));
const BRANDS = { curiositypop: '@curiositypoptv', ekthabharat: '@ekthabharat', invite: '@invite.shivallix', worldtoscale: '@theworldtoscale', pickfast: '@pickfastplay', toonnest: '@toonnestjungle' };
const brandOf = p => p.brand || 'shivallix';
const forPlace = (p, k) => k === 'fb' && p.fb ? { ...p, ...p.fb } : p;   // what this place gets
// Jay, 24 Dec 2026: "Shivallix page jo hai purana uske abse invite ki koi video nhi post honi chahiye" (no more invitation posts on the old Shivallix page).
const wrongPage = p => brandOf(p) === 'shivallix' && /^invite-|invite\.shivallix\.in/i.test(`${p.id} ${p.caption || ''} ${p.fb?.caption || ''}`);
const turnOf = p => brandOf(p) + (p.format === 'story' ? ' story' : '');   // a post and a story may go out in the same run
const sleep = ms => new Promise(r => setTimeout(r, ms));

const queue = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/queue.json'), 'utf8'));
const now = Date.now();
const due = queue.filter(p => ONLY ? p.id === ONLY
  : Date.parse(p.at) <= now && Date.parse(p.at) > now - MAX_AGE_H * 3600e3)
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));      // the file is not in time order: the oldest goes first
/** 9 am to 10 pm India time? Jay, 20 Dec 2026: a 6 am post went out. */
const awake = t => { const m = (Math.floor(t / 60000) + 330) % 1440; return m >= 540 && m < 1320; };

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
    let r; try { r = await gget(`/${id}`, { fields: 'status_code,status' }, token); } catch (e) { if (!NOT_YET.test(e.message) || s > 60) throw e; r = {}; }
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error(`Instagram processing ${r.status_code}: ${r.status || ''}`.slice(0, 200));
    await sleep(5000);
  }
  throw new Error('Instagram processing timed out');
}

// 24 Dec 2026: Instagram said "The media cannot be found" (2207006) for a picture it had just called finished. That answer is clear: nothing was published, so wait and ask again.
const NOT_YET = /\b2207006\b/;
async function igPublish(ig, id, token) {
  for (let i = 0; ; i++) {
    try { return (await gpost(`/${ig}/media_publish`, { creation_id: id }, token)).id; }
    catch (e) { if (!NOT_YET.test(e.message) || i >= 5) throw e; await sleep(10000); }
  }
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
  return igPublish(ig, box.id, token);
}

async function igSingle(p, ig, token, mark) {
  const box = await gpost(`/${ig}/media`, { image_url: url(p.slides[0]), caption: p.caption }, token);
  await igReady(box.id, token, 120);
  await mark();
  return igPublish(ig, box.id, token);
}

// Trial reel (Jay, 30 Dec 2026): `trial: true` shows the reel only to people who do not follow us, and it goes to Instagram only. It becomes a
// normal post only when Jay shares it with everyone in the Instagram app (MANUAL). Meta documents this for a video_url container, so there is no
// byte upload here, and no fallback: a trial that Instagram refuses fails, it never goes out as a normal reel.
const TRIAL = { graduation_strategy: 'MANUAL' };
async function igTrial(p, ig, token, mark, trial_params = TRIAL) {
  const box = await gpost(`/${ig}/media`, { media_type: 'REELS', caption: p.caption, video_url: url(p.video), ...(p.cover ? { cover_url: url(p.cover) } : {}), trial_params }, token);
  await igReady(box.id, token, 600);
  await mark();
  return igPublish(ig, box.id, token);
}

async function igReel(p, ig, token, mark) {
  if (p.trial) return igTrial(p, ig, token, mark);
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
  return igPublish(ig, id, token);
}

async function igStory(p, ig, token, mark) {
  if (p.video) return igReel(p, ig, token, mark);
  const box = await gpost(`/${ig}/media`, { media_type: 'STORIES', image_url: url(p.slides[0]) }, token);
  await igReady(box.id, token, 120);
  await mark();
  return igPublish(ig, box.id, token);
}

/* ---------------- Facebook Page ---------------- */

/** Facebook takes the video and works on it after the "finish" call: only what it did not turn down counts as posted. */
async function fbVideoOk(fin, id, token) {
  if (fin.success === false) throw new Error('Facebook did not accept the finished video');
  for (let s = 0; s < 120; s += 10) {
    let st; try { st = (await gget(`/${id}`, { fields: 'status' }, token)).status || {}; } catch { return; }   // cannot be read: take the finish answer
    const phases = [st.uploading_phase, st.processing_phase, st.publishing_phase].filter(Boolean);
    const wrong = phases.find(p => p.status === 'error');
    if (wrong || st.video_status === 'error') throw new Error(`Facebook could not process the video: ${wrong?.errors?.[0]?.message || wrong?.error?.message || 'no reason given'}`);
    if (st.video_status === 'ready' || st.publishing_phase?.status === 'complete') return;
    await sleep(10000);
  }
}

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
  const fin = await gpost(`/${page}/video_reels`, { upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description: p.caption }, token);
  await fbVideoOk(fin, start.video_id, token);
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
  const fin = await gpost(`/${page}/video_stories`, { upload_phase: 'finish', video_id: start.video_id }, token);
  await fbVideoOk(fin, start.video_id, token);
  return fin.post_id || start.video_id;
}

/* ---------------- run ---------------- */

if (DRY) {
  console.log(`Queue: ${queue.length} posts; due now: ${due.map(p => `${p.id} (${p.market} ${p.format})`).join(', ') || 'none'}`);
  console.log(`Jay said yes to: ${queue.filter(p => approved(p, ROOT)).map(p => p.id).join(', ') || 'none'}`);
  const ids = new Set();
  for (const p of queue) {
    if (ids.has(p.id)) console.log(`  ${p.id}: the id is in the queue twice (only the first would post)`);
    ids.add(p.id);
    const at = Date.parse(p.at);
    if (Number.isNaN(at)) console.log(`  ${p.id}: wrong time "${p.at}", it would never post`);
    else if (at > now && !awake(at)) console.log(`  ${p.id}: its time is outside 9 am to 10 pm India time, it would wait until 9 am`);
    const files = [...(p.video ? [p.video, p.cover] : p.slides), p.fb?.video].filter(Boolean);
    const missing = files.filter(f => !fs.existsSync(path.join(ROOT, f)));
    if (missing.length) console.log(`  ${p.id}: MISSING ${missing.join(', ')}`);
    if (Math.max((p.caption || '').length, (p.fb?.caption || '').length) > 2200) console.log(`  ${p.id}: caption too long`);
    if (brandOf(p) !== 'shivallix' && !BRANDS[brandOf(p)]) console.log(`  ${p.id}: UNKNOWN BRAND ${p.brand}`);
    if (priced(p)) console.log(`  ${p.id}: HAS A PRICE (not allowed)`);
    if (wrongPage(p) && at > now) console.log(`  ${p.id}: AN INVITATION POST FOR THE SHIVALLIX PAGE (not allowed, use brand "invite")`);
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
  const want = JSON.parse(fs.readFileSync(path.join(HERE, 'check.json'), 'utf8')), b = want.brand;   // brand: try them on that brand's account, whoever they are queued for
  const hit = b && (await db.collection('social_accounts').where('platform', '==', 'instagram').get()).docs.map(d => d.data()).find(x => String(x.handle).toLowerCase() === BRANDS[b]);
  const t = b ? hit && { id: hit.externalId, token: await tokenOf(`ig_${hit.externalId}`) } : targets.find(x => x.k === 'ig' && x.token);
  if (!t?.token) { console.error(`${b || 'shivallix'}: Instagram is not connected.`); process.exit(1); }
  if (b) { const key = hit.pageId && await tokenOf(`fb_${hit.pageId}`); console.log(`  ${b}: Facebook page ${key && (await gget(`/${hit.pageId}`, { fields: 'can_post' }, key)).can_post ? 'may be posted to' : 'NOT ready'}`); }
  const STOP = 'stopped before publishing'; let bad = 0;
  for (const id of want.ids) {
    const q = queue.find(x => x.id === id), p = q && (want.trial ? { ...q, trial: true } : q); if (!p) { bad++; console.log(`  ${id}: not in the queue`); continue; }
    const stop = () => { throw new Error(STOP); };
    if (p.trial) {   // a wrong value must be refused: proof that Instagram reads the trial setting and does not skip it
      try { await igTrial(p, t.id, t.token, stop, { graduation_strategy: 'NOT_A_STRATEGY' }); } catch (e) {
        if (e.message === STOP) { bad++; console.log(`  ${id}: Instagram IGNORES the trial setting, do not post trials`); continue; }
        console.log(`  ${id}: a wrong trial setting is refused (${String(e.message).slice(0, 200)})`);
      }
    }
    try { await (p.format === 'story' ? igStory : p.format === 'reel' ? igReel : p.slides.length > 1 ? igCarousel : igSingle)(p, t.id, t.token, stop); }
    catch (e) { if (e.message === STOP) console.log(`  ${id}: Instagram accepts it${p.trial ? ' as a trial reel' : ''}`); else { bad++; console.log(`  ${id}: REFUSED ${e.message}`); } }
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

const run = { at: new Date().toISOString(), due: 0, posted: 0, failed: 0, skipped: 0, notes: brandNotes };
if (!targets.some(t => t.token)) run.notes.push('Shivallix is not connected yet (social.shivallix.in → Connect Facebook & Instagram).');
if (cfg.enabled !== true) run.notes.push('Auto-posting is off (settings/autopost.enabled), nothing was posted.');

const doneBrand = new Map();   // whose turn is over in this run, and the set of stories it went to
const heldSet = new Set();
const placesOf = p => (targetsOf[brandOf(p)] || []).filter(t => t.k === 'fb' ? p.fb !== false && !p.trial : p.ig !== false);
const openOn = (p, st) => placesOf(p).filter(t => t.token && !st[t.k]?.postId);
for (const p of due) {
  const ref = db.doc(`social_autopost/${p.id}`);
  const st = (await ref.get()).data() || {};
  if (openOn(p, st).length || !targetsOf[brandOf(p)].length) run.due++; else continue;     // already out everywhere
  if (wrongPage(p)) { run.skipped++; run.notes.push(`${p.id} skipped: invitations go out only on their own page.`); continue; }
  if (!ONLY && !awake(Date.now())) { run.skipped++; run.notes.push(`${p.id} waits: outside 9 am to 10 pm India time.`); continue; }
  if (!approved(p, ROOT)) { run.skipped++; run.notes.push(`${p.id} held: waiting for approval.`); continue; }
  const set = p.format === 'story' && p.set || '';
  if (!ONLY && (heldSet.has(set) || (doneBrand.has(turnOf(p)) && !(set && doneBrand.get(turnOf(p)) === set)))) { run.skipped++; continue; }
  if (priced(p)) { run.skipped++; run.notes.push(`${p.id} skipped: caption shows a price.`); continue; }
  let any = false;
  for (const t of placesOf(p)) {
    if (!t.token || cfg.enabled !== true) continue;
    const prev = st[t.k] || {};
    if (prev.publishing || prev.postId) continue;          // started or done before: never post twice
    if ((prev.tries || 0) >= 3 && !ONLY) continue;          // a hand-started run (ONLY_ID) may try again
    const mark = () => ref.set({ [t.k]: { publishing: true, at: new Date().toISOString() } }, { merge: true });
    try {
      const fn = p.format === 'story' ? (t.k === 'ig' ? igStory : fbStory) : t.k === 'ig' ? (p.format === 'reel' ? igReel : p.slides.length > 1 ? igCarousel : igSingle) : (p.format === 'reel' ? fbReel : fbPhotos);
      const postId = await fn(forPlace(p, t.k), t.id, t.token, mark);
      let link = '';
      if (t.k === 'ig') { try { link = (await gget(`/${postId}`, { fields: 'permalink' }, t.token)).permalink || ''; } catch { /* fine */ } }
      await ref.set({ id: p.id, market: p.market, format: p.format, [t.k]: { postId, link, publishing: false, error: FieldValue.delete(), at: new Date().toISOString() }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      run.posted++; any = true;
      console.log(`  ${p.id} → ${t.k} posted`);
    } catch (e) {
      const cur = (await ref.get()).data()?.[t.k] || {};
      await ref.set({ id: p.id, market: p.market, format: p.format, [t.k]: { ...cur, ...(NOT_YET.test(e.message) ? { publishing: false } : {}), error: String(e.message).slice(0, 300), tries: (prev.tries || 0) + 1, at: new Date().toISOString() }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      run.failed++; if (set) heldSet.add(set);
      console.log(`  ${p.id} → ${t.k} FAILED: ${String(e.message).slice(0, 160)}`);
    }
  }
  if (any) doneBrand.set(turnOf(p), set);
}

// Posts that got too old while they waited drop out of "due" without a word: name each one once, and let the run fail so GitHub sends its mail.
const MISSED_H = 96;
if (cfg.enabled === true && !ONLY) for (const p of queue) {
  const age = now - Date.parse(p.at);
  if (!(age >= MAX_AGE_H * 3600e3 && age < MISSED_H * 3600e3) || brandOf(p) !== 'shivallix' || wrongPage(p) || !approved(p, ROOT)) continue;
  const ref = db.doc(`social_autopost/${p.id}`), st = (await ref.get()).data() || {};
  const never = openOn(p, st).filter(t => !st[t.k]?.error).map(t => t.k);
  if (!never.length || st.missed) continue;
  await ref.set({ id: p.id, market: p.market, format: p.format, missed: { on: never, at: new Date().toISOString() }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  run.missed = (run.missed || 0) + 1;
  run.notes.push(`${p.id} never went out on ${never.join(' and ')}${priced(p) ? ' (its caption shows a price)' : ''} and is too old now.`);
}

await db.doc('social_autopost/_status').set({ ...run, left: queue.filter(p => Date.parse(p.at) > now).length, updatedAt: FieldValue.serverTimestamp() });
console.log(`Auto-post: ${run.due} due, ${run.posted} posted, ${run.failed} failed. ${run.notes.join(' ')}`);
if (run.failed || run.missed) process.exitCode = 1;
