// Local tool: turns the rendered Shivallix reels + infographics into content/queue.json + content/media/.
//   node content/import.mjs [--start=2026-12-05] [--src=D:/shivallix/marketing/instagram]
// Reads <src>/reels/out/reels.json and <src>/infographics/export/posts.json (market IN, US or ALL).
// Two slots a day: India 14:00 UTC (7:30 pm IST) and US 03:30 UTC (9 am IST, still US evening: nothing goes out between 10 pm and 9 am IST). Each day one slot gets a
// reel and the other an infographic (they swap daily). IN posts only go to the India slot, US posts only to the
// US slot, ALL posts to either. Posts already queued keep their time, so it can be re-run after adding posts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const SRC = arg('src', 'D:/shivallix/marketing/instagram');
const START = arg('start', new Date(Date.now() + 86400e3).toISOString().slice(0, 10));
const DAY = 86400e3;
const SLOTS = [{ m: 'IN', t: '14:00:00Z', add: 0 }, { m: 'US', t: '03:30:00Z', add: DAY }];   // US = next UTC day
const PRICE = /[₹$]\s?\d|\b(?:rs\.?|inr|usd)\s?\d|\d\s?(?:rs|inr|usd|rupees|dollars)\b/i;

const read = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
const qFile = path.join(HERE, 'queue.json');
const queue = read(qFile);
const have = new Set(queue.map(p => p.id));
const fresh = p => !have.has(p.id) && !PRICE.test(p.caption || '');
const reels = read(path.join(SRC, 'reels/out/reels.json')).filter(fresh);
const infos = read(path.join(SRC, 'infographics/export/posts.json')).filter(fresh);

const copy = (from, to) => {
  const dst = path.join(ROOT, to);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(SRC, from), dst);
  return to;
};
function entry(p, isReel, market, at) {
  const base = `content/media/${p.id}`;
  const e = { id: p.id, market, format: isReel ? 'reel' : (p.slides.length > 1 ? 'carousel' : 'image'), title: p.title || p.id, caption: p.caption, at };
  if (isReel) { e.video = copy(p.file, `${base}/reel.mp4`); if (p.cover) e.cover = copy(p.cover, `${base}/cover.jpg`); }
  else e.slides = p.slides.map((s, i) => copy(path.isAbsolute(s) ? s : path.join('infographics', s.replace(/^infographics[\\/]/, '')), `${base}/${String(i + 1).padStart(2, '0')}.jpg`));
  return e;
}
// take the first item that fits this slot's market (own market first, then ALL)
const take = (list, m) => {
  let i = list.findIndex(p => p.market === m);
  if (i < 0) i = list.findIndex(p => p.market === 'ALL');
  return i < 0 ? null : list.splice(i, 1)[0];
};

const lastAt = queue.map(p => Date.parse(p.at)).sort((a, b) => b - a)[0];
let day = lastAt ? Date.parse(new Date(lastAt).toISOString().slice(0, 10)) + (lastAt % DAY > 12 * 3600e3 ? DAY : 0) : Date.parse(START);
for (let d = 0; (reels.length || infos.length) && d < 120; d++, day += DAY) {
  SLOTS.forEach((s, si) => {
    const at = new Date(day + s.add + Date.parse(`1970-01-01T${s.t}`)).toISOString();
    if (queue.some(p => p.at === at)) return;
    const wantReel = (d + si) % 2 === 0;
    let p = take(wantReel ? reels : infos, s.m), isReel = wantReel;
    if (!p) { p = take(wantReel ? infos : reels, s.m); isReel = !wantReel; }
    if (p) queue.push(entry(p, isReel, s.m, at));
  });
}
queue.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
fs.writeFileSync(qFile, JSON.stringify(queue, null, 1));
for (const m of ['IN', 'US']) {
  const q = queue.filter(p => p.market === m);
  console.log(`${m} slot: ${q.length} posts (${q.filter(p => p.format === 'reel').length} reels), ${q[0]?.at.slice(0, 10)} → ${q.at(-1)?.at.slice(0, 10)}`);
}
console.log('left over (no slot fits):', reels.length + infos.length);
