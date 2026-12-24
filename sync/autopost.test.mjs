// Test of the auto-post job and its clock with stand-ins: nothing is sent, no key is needed.  node sync/autopost.test.mjs
// AUTOPOST_FILE / CLOCK_FILE run the same tests on another copy of the code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stamp } from './ok.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.AUTOPOST_FILE || path.join(HERE, 'autopost.mjs');
const CLOCK = process.env.CLOCK_FILE || path.join(HERE, '../appscript/Code.gs');
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'autopost-'));
const put = (f, t) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
put('package.json', '{"type":"module"}');
put('m/a.jpg', 'a'); put('m/v.mp4', 'v');
fs.copyFileSync(FILE, (fs.mkdirSync(path.join(ROOT, 'sync')), path.join(ROOT, 'sync/autopost.mjs')));
fs.copyFileSync(path.join(HERE, 'ok.mjs'), path.join(ROOT, 'sync/ok.mjs'));

// Stand-in Firestore: one JSON file.
put('node_modules/firebase-admin/package.json', '{"name":"firebase-admin","type":"module","main":"index.js"}');
put('node_modules/firebase-admin/index.js', `
import fs from 'node:fs';
const F = process.env.T_DB, load = () => JSON.parse(fs.readFileSync(F, 'utf8')), save = d => fs.writeFileSync(F, JSON.stringify(d));
const DEL = { __del: 1 };
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) {
  if (v && v.__del) delete a[k]; else if (v && typeof v === 'object' && !Array.isArray(v)) a[k] = merge(a[k] && typeof a[k] === 'object' ? a[k] : {}, v);
  else if (v !== undefined) a[k] = v; } return a; };
const doc = p => ({ id: p.split('/').pop(), get: async () => { const v = load()[p]; return { exists: !!v, data: () => v }; },
  set: async (v, o) => { const d = load(); d[p] = merge(o && o.merge ? d[p] || {} : {}, v); save(d); } });
const col = (c, f = () => true) => ({ where: (k, _o, v) => col(c, x => f(x) && x[k] === v),
  get: async () => ({ docs: Object.entries(load()).filter(([p, v]) => p.startsWith(c + '/') && f(v)).map(([p, v]) => ({ id: p.split('/').pop(), data: () => v })) }) });
const firestore = () => ({ doc, collection: c => col(c), settings() {}, getAll: async (...r) => Promise.all(r.map(x => x.get())) });
firestore.FieldValue = { serverTimestamp: () => 'now', delete: () => DEL };
export default { initializeApp() {}, credential: { cert: () => ({}) }, firestore };
`);
// Stand-in clock and Graph API.
put('pre.mjs', `
import fs from 'node:fs';
let off = Date.parse(process.env.T_NOW) - Date.now();
const D = Date; globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } };
const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => { off += ms || 0; return st(f, 0, ...a); };
const rules = JSON.parse(process.env.T_RULES || '[]'); let n = 0;
globalThis.fetch = async (u, init = {}) => {
  const url = String(u), body = String(init.body instanceof URLSearchParams ? init.body : ''), line = (init.method || 'GET') + ' ' + url.replace(/https:\\/\\/[^/]+(\\/v23\\.0)?/, '') + ' ' + body;
  if (process.env.T_STEP) off += Number(process.env.T_STEP);
  fs.appendFileSync(process.env.T_LOG, new Date().toISOString() + ' ' + line + '\\n');
  const r = rules.find(([re]) => new RegExp(re).test(line));
  const out = r ? r[1] : /status_code/.test(url) ? { status_code: 'FINISHED' } : /fields=status/.test(url) ? { status: { video_status: 'ready' } }
    : /video_(reels|stories)/.test(url) ? (/start/.test(body) ? { video_id: 'v' + ++n, upload_url: 'https://up.test/x' } : { success: true, post_id: 'p' + ++n }) : { id: 'id' + ++n, success: true };
  return new Response(JSON.stringify(out), { status: out.error ? 400 : 200 });
};
`);

const base = () => ({ 'settings/autopost': { enabled: true, igId: 'IG', fbPageId: 'FB' }, 'social_private/ig_IG': { pageToken: 't' }, 'social_private/fb_FB': { pageToken: 't' } });
const item = (id, at, o = {}) => { const p = { id, market: 'IN', format: 'image', title: id, caption: 'Text ' + id, slides: ['m/a.jpg'], at, ...o }; if (p.format === 'reel') { delete p.slides; p.video = 'm/v.mp4'; } p.ok = o.ok === undefined ? stamp(p, ROOT) : o.ok; return p; };
let db = path.join(ROOT, 'db.json');
function run(queue, now, { data, rules = [], step = '', args = [] } = {}) {
  put('content/queue.json', JSON.stringify(queue));
  if (data) fs.writeFileSync(db, JSON.stringify(data));
  const log = path.join(ROOT, 'log.txt'); fs.writeFileSync(log, '');
  const r = spawnSync(process.execPath, ['--import', './pre.mjs', 'sync/autopost.mjs', ...args], { cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, ONLY_ID: '', FIREBASE_SERVICE_ACCOUNT: '{}', T_DB: db, T_LOG: log, T_NOW: now, T_RULES: JSON.stringify(rules), T_STEP: step } });
  const calls = fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
  return { out: r.stdout + r.stderr, code: r.status, calls, d: JSON.parse(fs.readFileSync(db, 'utf8')), pub: calls.filter(c => /media_publish|\/feed |finish/.test(c)) };
}
const posted = (r, id) => !!(r.d['social_autopost/' + id]?.ig?.postId || r.d['social_autopost/' + id]?.fb?.postId);

let bad = 0;
const test = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 6).join('\n       ')); } };

test('a due post goes out once on both accounts, and never again', () => {
  const q = [item('a', '2026-12-22T07:30:00Z')];
  const r = run(q, '2026-12-22T07:31:30Z', { data: base() });
  assert.equal(r.pub.length, 2); assert.equal(r.code, 0);
  assert.equal(run(q, '2026-12-22T08:01:30Z').pub.length, 0);
});
test('a post without Jay\'s yes, or changed after it, stays unposted', () => {
  const q = [item('a', '2026-12-22T07:30:00Z', { ok: '' }), item('b', '2026-12-22T07:30:00Z')]; q[1].caption = 'other';
  assert.equal(run(q, '2026-12-22T07:31:30Z', { data: base() }).calls.length, 0);
});
test('a late post goes before the newer one, whatever the order in the file', () => {
  const r = run([item('new', '2026-12-22T07:30:00Z'), item('late', '2026-12-22T04:30:00Z')], '2026-12-22T07:31:30Z', { data: base() });
  assert.deepEqual([posted(r, 'late'), posted(r, 'new')], [true, false]);
});
test('nothing goes out between 10 pm and 9 am India time, whatever the market', () => {
  for (const market of ['IN', 'US', 'curiositypop', 'ALL']) for (const now of ['2026-12-22T00:31:00Z', '2026-12-22T16:45:00Z', '2026-12-22T03:20:00Z'])
    assert.equal(run([item('n', '2026-12-22T00:10:00Z', { market }), item('m', '2026-12-21T16:00:00Z', { market })], now, { data: base() }).pub.length, 0, market + ' ' + now);
});
test('a run that started before 10 pm does not start another post after it', () => {
  const r = run([item('a', '2026-12-22T15:30:00Z'), item('s', '2026-12-22T15:30:00Z', { format: 'story' })], '2026-12-22T16:28:00Z', { data: base(), step: '60000' });
  assert.deepEqual([posted(r, 'a'), posted(r, 's')], [true, false]);
});
test('a refused upload is tried again, and the old error is gone once it worked', () => {
  const q = [item('a', '2026-12-22T07:30:00Z')], no = [['POST /IG/media ', { error: { message: 'busy', code: 2 } }]];
  const r = run(q, '2026-12-22T07:31:30Z', { data: base(), rules: no });
  assert.equal(r.code, 1); assert.match(r.d['social_autopost/a'].ig.error, /busy/);
  const s = run(q, '2026-12-22T08:01:30Z');
  assert.ok(s.d['social_autopost/a'].ig.postId); assert.equal(s.d['social_autopost/a'].ig.error, undefined);
});
test('an unclear answer to the publish call is never tried again', () => {
  const q = [item('a', '2026-12-22T07:30:00Z')];
  run(q, '2026-12-22T07:31:30Z', { data: base(), rules: [['media_publish', { error: { message: 'unknown', code: 1 } }]] });
  assert.equal(run(q, '2026-12-22T08:01:30Z').calls.length, 0);
});
test('a Facebook reel that Facebook refuses or cannot process is not marked as posted', () => {
  const q = [item('r', '2026-12-22T07:30:00Z', { format: 'reel' })];
  for (const rules of [[['upload_phase=finish', { success: false }]], [['fields=status$|fields=status ', { status: { video_status: 'error', processing_phase: { status: 'error', errors: [{ message: 'bad codec' }] } } }]]]) {
    const r = run(q, '2026-12-22T07:31:30Z', { data: base(), rules });
    assert.equal(r.d['social_autopost/r'].fb.postId, undefined, JSON.stringify(rules)); assert.ok(r.d['social_autopost/r'].fb.error); assert.equal(r.code, 1);
    assert.equal(run(q, '2026-12-22T08:01:30Z').calls.length, 0);   // still never twice
  }
});
test('the count of due posts leaves out what is already posted', () => {
  const q = [item('a', '2026-12-22T04:30:00Z'), item('b', '2026-12-22T07:30:00Z')];
  run(q.slice(0, 1), '2026-12-22T04:31:30Z', { data: base() });
  assert.equal(run(q, '2026-12-22T07:31:30Z').d['social_autopost/_status'].due, 1);
});
test('a post that got too old without going out is reported once', () => {
  const q = [item('gone', '2026-12-20T07:30:00Z')];
  const r = run(q, '2026-12-22T07:31:30Z', { data: base() });
  assert.equal(r.pub.length, 0); assert.equal(r.code, 1); assert.match(r.d['social_autopost/_status'].notes.join(' '), /gone/);
  assert.equal(run(q, '2026-12-22T08:01:30Z').code, 0);
});
const shop = () => ({ ...base(), 'social_accounts/i': { platform: 'instagram', handle: '@invite.shivallix', externalId: 'IGI', pageId: 'FBI' }, 'social_private/ig_IGI': { pageToken: 't' }, 'social_private/fb_FBI': { pageToken: 't' } });
test('Facebook gets its own text and film where a post has them, Instagram the others', () => {
  put('m/fb.mp4', 'facebook film'); const q = [item('k', '2026-12-25T14:00:00Z', { brand: 'invite', format: 'reel', caption: 'Comment KITE', fb: { caption: 'https://invite.shivallix.in/f/kite', video: 'm/fb.mp4' } })];
  const r = run(q, '2026-12-25T14:01:30Z', { data: shop() }), has = (re, s) => r.calls.some(c => re.test(c) && c.includes(encodeURIComponent(s).replace(/%20/g, '+')));
  assert.equal(r.pub.length, 2); assert.equal(r.code, 0); assert.ok(has(/IGI\/media /, 'Comment KITE')); assert.ok(!has(/FBI/, 'Comment KITE')); assert.ok(has(/FBI\/video_reels.*finish/, 'https://invite.shivallix.in/f/kite')); assert.ok(!r.calls.some(c => /\/IG\/|\/FB\//.test(c)), 'nothing on the Shivallix accounts');
  q[0].fb.caption = 'changed after the yes'; assert.equal(run(q, '2026-12-25T14:01:30Z', { data: shop() }).pub.length, 0);
});
test('fb: false keeps a post on Instagram only', () => {
  const q = [item('o', '2026-12-25T07:00:00Z', { brand: 'invite', format: 'reel', fb: false })], r = run(q, '2026-12-25T07:01:30Z', { data: shop() });
  assert.equal(r.pub.length, 1); assert.equal(r.code, 0); assert.ok(r.pub[0].includes('/IGI/media_publish')); assert.ok(!r.calls.some(c => /\/FBI\//.test(c)));
  const s = run(q, '2026-12-25T07:31:30Z'); assert.equal(s.pub.length, 0); assert.equal(s.d['social_autopost/_status'].due, 0);
  delete q[0].fb; assert.equal(run(q, '2026-12-25T07:31:30Z', { data: shop() }).pub.length, 0, 'the yes was for Instagram only');
});
test('nothing about invitations goes out on the Shivallix page any more, not even by hand', () => {
  const now = '2026-12-25T07:01:30Z', at = '2026-12-25T07:00:00Z', link = { caption: 'Make yours: https://invite.shivallix.in' };
  for (const q of [[item('invite-kites', at, { format: 'reel' })], [item('invite-story-s7a', at, { format: 'story' })], [item('kankotri', at, link)]]) {
    const r = run(q, now, { data: base() }); assert.equal(r.pub.length, 0, q[0].id); assert.equal(r.code, 0); assert.ok(r.out.includes('invitations go out only on their own page'));
    assert.equal(run(q, now, { data: base(), args: ['--only=' + q[0].id] }).pub.length, 0, q[0].id + ' by hand');
    assert.equal(run(q, '2026-12-27T07:01:30Z').code, 0, 'and it is not reported as missed');
  }
  const r = run([item('invite-kites', at, { format: 'reel' }), item('ramesh', '2026-12-25T07:00:01Z')], now, { data: base() }); assert.equal(r.pub.length, 2); assert.ok(posted(r, 'ramesh') && !posted(r, 'invite-kites'), 'the other post still has its turn');
  assert.equal(run([item('invite-reel-x', at, { ...link, brand: 'invite', format: 'reel' })], now, { data: shop() }).pub.length, 2, 'the shop has its own page');
  assert.match(run([item('invite-kites', at)], '2026-12-25T06:00:00Z', { args: ['--dry'] }).out, /AN INVITATION POST FOR THE SHIVALLIX PAGE/);
});
test('a price goes out only on the invitation shop\'s own page', () => {
  const o = { caption: '₹399, no app needed' };
  assert.equal(run([item('p', '2026-12-25T14:00:00Z', { ...o, brand: 'invite' })], '2026-12-25T14:01:30Z', { data: shop() }).pub.length, 2);
  assert.equal(run([item('p', '2026-12-25T14:00:00Z', o)], '2026-12-25T14:01:30Z', { data: shop() }).pub.length, 0);
});
test('the stories of one set go out together and in order, other stories wait; after a failure the rest of the set waits', () => {
  const T = i => '2026-12-22T07:30:0' + i + 'Z', S = (id, i, o = {}) => item(id, T(i), { format: 'story', caption: '', fb: false, ...o });
  const q = () => [S('s2', 2, { set: 'h' }), S('other', 4), S('s1', 1, { set: 'h' }), S('s3', 3, { set: 'h' }), S('noyes', 0, { set: 'h', ok: '' }), item('post', T(0))], ids = r => [...r.out.matchAll(/(\S+) → ig posted/g)].map(m => m[1]);
  let r = run(q(), '2026-12-22T07:31:30Z', { data: base() }); assert.deepEqual(ids(r), ['post', 's1', 's2', 's3']);
  r = run(q(), '2026-12-22T08:01:30Z'); assert.deepEqual(ids(r), ['other']);
  const one = q().filter(p => p.set && p.ok); one.find(p => p.id === 's2').slides = ['m/b.jpg']; put('m/b.jpg', 'b'); one.forEach(p => { p.ok = stamp(p, ROOT); });
  r = run(one, '2026-12-22T07:31:30Z', { data: base(), rules: [['m%2Fb\\.jpg', { error: { message: 'no' } }]] }); assert.deepEqual(ids(r), ['s1']);
  r = run(one, '2026-12-22T08:01:30Z'); assert.deepEqual(ids(r), ['s2', 's3']);
});
test('"the media cannot be found" is asked again, and a post that never gets through stays open for the next run', () => {
  const q = [item('s1', '2026-12-22T07:30:00Z', { format: 'story', caption: '', fb: false, set: 'h' })], no = [['media_publish', { error: { message: 'The media with ID 1 cannot be found.', code: 24, error_subcode: 2207006 } }]];
  const r = run(q, '2026-12-22T07:31:30Z', { data: base(), rules: no }); assert.equal(r.pub.length, 6); assert.equal(posted(r, 's1'), false); assert.equal(r.code, 1);
  assert.equal(posted(run(q, '2026-12-22T08:01:30Z'), 's1'), true);
});
test('--dry names a wrong time, a double id and a time outside 9 am to 10 pm', () => {
  const q = [item('x', 'tomorrow'), item('y', '2099-01-01T00:30:00Z'), item('z', '2099-01-01T07:30:00Z'), item('z', '2099-01-01T08:30:00Z')];
  const o = run(q, '2026-12-22T07:31:30Z', { data: base(), args: ['--dry'] }).out;
  assert.match(o, /x: .*time/i); assert.match(o, /y: .*9 am/); assert.match(o, /z: .*twice/i); assert.doesNotMatch(o, /z: .*9 am/);
});

// The clock (Apps Script): a whole day, minute by minute.
const starts = [];
{
  let t = Date.parse('2026-12-22T00:00:00Z'); const D = Date, props = {};
  const ctx = { console: { log() {} }, UrlFetchApp: { fetch: (u) => { const m = /workflows\/([\w-]+)\.yml\/dispatches/.exec(u); if (m) starts.push([m[1], new D(t + 19800e3).toISOString().slice(11, 16)]);
    return { getResponseCode: () => m ? 204 : /firestore/.test(u) ? 200 : 500, getContentText: () => '{"fields":{"token":{"stringValue":"x"}}}' }; } },
  ScriptApp: { getOAuthToken: () => 'x' }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; }, getKeys: () => Object.keys(props) }) },
  Date: class extends D { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(CLOCK, 'utf8').replace('exportYouTubeStats(); props', 'props'), ctx);
  for (let i = 0; i < 1440; i++, t += 60000) { try { ctx.tick(); } catch { /* shown in Apps Script only */ } }
}
const posts = starts.filter(s => s[0] === 'autopost').map(s => s[1]).sort(), min = s => +s.slice(0, 2) * 60 + +s.slice(3);
test('the clock starts posting within 5 minutes of every time in the queue, with a second try before 10 pm', () => {
  const times = [...new Set(JSON.parse(fs.readFileSync(path.join(HERE, '../content/queue.json'), 'utf8')).filter(p => Date.parse(p.at) > Date.parse('2026-12-20T06:00:00Z')).map(p => new Date(Date.parse(p.at) + 19800e3).toISOString().slice(11, 16)))].filter(x => /:[03]0$/.test(x));
  for (const x of times) { assert.ok(posts.some(s => min(s) - min(x) >= 0 && min(s) - min(x) <= 5), x + ' has no start; starts: ' + posts.join(' ')); assert.ok(posts.filter(s => min(s) > min(x) && min(s) - min(x) <= 60).length >= 2, x + ' has no second try'); }
});
test('the clock never starts posting outside 9 am to 10 pm, and starts the lead finder at 7 am twice', () => {
  for (const s of posts) assert.ok(min(s) >= 540 && min(s) < 1320, s);
  assert.deepEqual(starts.filter(s => s[0] === 'finder').map(s => s[1]), ['07:00', '07:20']);
});

fs.rmSync(ROOT, { recursive: true, force: true });
console.log(bad ? `${bad} FAILED` : 'Auto-post tests passed.');
process.exitCode = bad ? 1 : 0;
