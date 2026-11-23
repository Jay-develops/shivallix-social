// Content analysis: which formats, days, times, caption styles, hashtags and topics
// perform best. Pure functions — no DOM.
//
// Uses medians (not averages) so one viral post doesn't distort a whole group.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const BLOCKS = [
  { label: '12–4 AM', short: '12a', from: 0 },
  { label: '4–8 AM', short: '4a', from: 4 },
  { label: '8 AM–12 PM', short: '8a', from: 8 },
  { label: '12–4 PM', short: '12p', from: 12 },
  { label: '4–8 PM', short: '4p', from: 16 },
  { label: '8 PM–12 AM', short: '8p', from: 20 },
];
export const TYPE_LABEL = {
  reel: 'Reels', video: 'Videos', short: 'Shorts', image: 'Images', carousel: 'Carousels', text: 'Text posts', link: 'Link posts', story: 'Stories',
};
export const CAPTION_BUCKETS = [
  { key: 'none', label: 'No caption', test: (n) => n === 0 },
  { key: 'short', label: 'Short (<50)', test: (n) => n > 0 && n < 50 },
  { key: 'medium', label: 'Medium (50–150)', test: (n) => n >= 50 && n < 150 },
  { key: 'long', label: 'Long (150–400)', test: (n) => n >= 150 && n < 400 },
  { key: 'xlong', label: 'Very long (400+)', test: (n) => n >= 400 },
];
export const TAG_BUCKETS = [
  { key: '0', label: 'None', test: (n) => n === 0 },
  { key: '1-3', label: '1–3', test: (n) => n >= 1 && n <= 3 },
  { key: '4-10', label: '4–10', test: (n) => n >= 4 && n <= 10 },
  { key: '11+', label: '11+', test: (n) => n >= 11 },
];
export const DURATION_BUCKETS = [
  { key: 's', label: '≤ 60 s', test: (s) => s <= 60 },
  { key: 'm', label: '1–3 min', test: (s) => s > 60 && s <= 180 },
  { key: 'l', label: '3–10 min', test: (s) => s > 180 && s <= 600 },
  { key: 'xl', label: '10+ min', test: (s) => s > 600 },
];

const STOP = new Set(`a an the and or but if then else for to of in on at by with from up down out over under again further once here there when where why how all any both each few more most other some such no nor not only own same so than too very can will just don should now is are was were be been being have has had do does did doing this that these those i me my we our you your he him his she her it its they them their what which who whom am get got also into about after before like just one two new day time make made see watch video videos reel reels post follow share comment comments subscribe channel link bio more full part episode today now let lets dont cant wont its youre thats
hai ka ki ke ko se me mein main aur ye yeh woh wo kya kaise kyu kyun nahi nhi bhi tha thi the ho hota hoti hote kar karo karna kare jo to toh par pe hum tum aap apna apni apne ek do teen sab ab jab tak liye wala wali wale ne bhai`.split(/\s+/));

export function median(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export const captionOf = (p) => p.caption || p.title || '';
export const engagementOf = (p) => (p.likes || 0) + (p.comments || 0) + (p.shares || 0) + (p.saves || 0);

export function metricOf(p, metric) {
  switch (metric) {
    case 'views': return p.views;
    case 'engagement': return engagementOf(p);
    case 'engRate': return p.views ? engagementOf(p) / p.views : null;
    default: return p[metric];
  }
}

export function hashtagsOf(text) {
  return [...new Set((text.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.toLowerCase()))];
}

export function wordsOf(text) {
  const clean = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][\p{L}\p{N}_]+/gu, ' ')
    .toLowerCase();
  const words = clean.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)];
}

/** Monday-based day index and hour in the viewer's local time. */
function when(p) {
  if (!p.date) return null;
  const d = new Date(p.date);
  if (Number.isNaN(d.getTime())) return null;
  return { day: (d.getDay() + 6) % 7, hour: d.getHours() };
}

function group(items, keyFn) {
  const map = new Map();
  for (const it of items) {
    const keys = [].concat(keyFn(it) ?? []);
    for (const k of keys) {
      if (k == null) continue;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(it);
    }
  }
  const out = new Map();
  for (const [k, list] of map) out.set(k, { key: k, n: list.length, med: median(list.map((x) => x.v)), items: list });
  return out;
}

/**
 * @param posts  [{...post, a: account}]
 * @param metric 'views' | 'engRate' | 'engagement' | 'shares' | 'saves' | 'comments'
 * @param normalize  divide each post's value by its account's median (→ "× typical")
 */
export function analyze(posts, metric, { normalize = true } = {}) {
  let items = posts
    .map((p) => ({ p, v: metricOf(p, metric) }))
    .filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));

  if (normalize) {
    const byAcct = new Map();
    for (const x of items) {
      const id = x.p.a?.id;
      if (!byAcct.has(id)) byAcct.set(id, []);
      byAcct.get(id).push(x.v);
    }
    const med = new Map([...byAcct].map(([id, vs]) => [id, median(vs)]));
    items = items
      .map((x) => { const m = med.get(x.p.a?.id); return { ...x, raw: x.v, v: m > 0 ? x.v / m : null }; })
      .filter((x) => x.v != null);
  }

  for (const x of items) {
    const cap = captionOf(x.p);
    x.tags = hashtagsOf(cap);
    x.words = wordsOf(cap);
    x.when = when(x.p);
    x.capLen = cap.replace(/#[\p{L}\p{N}_]+/gu, '').trim().length;
  }

  const overall = median(items.map((x) => x.v));
  const lift = (g) => (overall ? g.med / overall : null);
  const asList = (map, order) => {
    const list = [...map.values()].map((g) => ({ ...g, lift: lift(g) }));
    return order ? order.map((k) => list.find((g) => g.key === k) || { key: k, n: 0, med: null, lift: null }) : list;
  };

  const byType = asList(group(items, (x) => x.p.type || 'other')).sort((a, b) => b.n - a.n);
  const byDay = asList(group(items, (x) => x.when?.day), [0, 1, 2, 3, 4, 5, 6]);
  const byBlock = asList(group(items, (x) => (x.when ? Math.floor(x.when.hour / 4) : null)), [0, 1, 2, 3, 4, 5]);
  const heat = asList(group(items, (x) => (x.when ? `${x.when.day}-${Math.floor(x.when.hour / 4)}` : null)));
  const byCaption = asList(group(items, (x) => CAPTION_BUCKETS.find((b) => b.test(x.capLen))?.key), CAPTION_BUCKETS.map((b) => b.key));
  const byTags = asList(group(items, (x) => TAG_BUCKETS.find((b) => b.test(x.tags.length))?.key), TAG_BUCKETS.map((b) => b.key));
  const withDur = items.filter((x) => typeof x.p.duration === 'number');
  const byDuration = asList(group(withDur, (x) => DURATION_BUCKETS.find((b) => b.test(x.p.duration))?.key), DURATION_BUCKETS.map((b) => b.key));
  const hashtags = asList(group(items, (x) => x.tags)).filter((g) => g.n >= 2).sort((a, b) => b.med - a.med || b.n - a.n);
  const words = asList(group(items, (x) => x.words)).filter((g) => g.n >= 3);

  const ranked = [...items].sort((a, b) => b.v - a.v);
  return {
    n: items.length, overall, metric, normalize, items, ranked,
    byType, byDay, byBlock, heat, byCaption, byTags, byDuration, durationN: withDur.length, hashtags, words,
  };
}

/** Plain-language recommendations from an analysis. */
export function recommend(an, { metricLabel = 'views', fmt = (v) => v.toFixed(1) } = {}) {
  const recs = [];
  if (an.n < 4) return [{ icon: 'ℹ️', text: `Only ${an.n} post${an.n === 1 ? '' : 's'} in this range. Widen the date range or sync more history for reliable patterns.` }];
  const MIN = 3;
  const strong = (g) => g && g.n >= MIN && g.lift != null;
  const rel = (g) => (an.normalize ? `${g.lift.toFixed(1)}× the typical ${metricLabel}` : `${fmt(g.med)} typical ${metricLabel} (${g.lift.toFixed(1)}× overall)`);
  const best = (list) => list.filter(strong).sort((a, b) => b.lift - a.lift)[0];
  const worst = (list) => list.filter(strong).sort((a, b) => a.lift - b.lift)[0];

  const bt = best(an.byType);
  const wt = worst(an.byType);
  if (bt && bt.lift >= 1.15) {
    recs.push({ icon: '🎬', text: `<b>${TYPE_LABEL[bt.key] || bt.key}</b> perform best: ${rel(bt)} across ${bt.n} posts.${wt && wt.key !== bt.key && wt.lift < 0.85 ? ` ${TYPE_LABEL[wt.key] || wt.key} lag at ${wt.lift.toFixed(1)}×.` : ''}` });
  }
  const bd = best(an.byDay);
  const wd = worst(an.byDay);
  if (bd && bd.lift >= 1.15) {
    recs.push({ icon: '📅', text: `<b>${DAYS_LONG[bd.key]}</b> is your strongest day (${bd.lift.toFixed(1)}×, ${bd.n} posts)${wd && wd.key !== bd.key && wd.lift < 0.85 ? `; <b>${DAYS_LONG[wd.key]}</b> is weakest (${wd.lift.toFixed(1)}×)` : ''}.` });
  }
  const bb = best(an.byBlock);
  if (bb && bb.lift >= 1.15) recs.push({ icon: '⏰', text: `Posts published <b>${BLOCKS[bb.key].label}</b> do best (${bb.lift.toFixed(1)}×, ${bb.n} posts).` });
  const hot = an.heat.filter((g) => g.n >= 2 && g.lift >= 1.5).sort((a, b) => b.lift - a.lift)[0];
  if (hot) {
    const [d, b] = hot.key.split('-').map(Number);
    recs.push({ icon: '🔥', text: `Sweet spot: <b>${DAYS_LONG[d]} ${BLOCKS[b].label}</b> (${hot.lift.toFixed(1)}×, ${hot.n} posts).` });
  }
  const bc = best(an.byCaption);
  if (bc && bc.lift >= 1.15) recs.push({ icon: '✍️', text: `<b>${CAPTION_BUCKETS.find((c) => c.key === bc.key).label.toLowerCase()}</b> captions work best (${bc.lift.toFixed(1)}×, ${bc.n} posts).` });
  const bh = best(an.byTags);
  if (bh && bh.lift >= 1.15) recs.push({ icon: '#️⃣', text: `Using <b>${TAG_BUCKETS.find((c) => c.key === bh.key).label.toLowerCase()} hashtags</b> performs best (${bh.lift.toFixed(1)}×, ${bh.n} posts).` });
  const bdur = best(an.byDuration);
  if (bdur && bdur.lift >= 1.15) recs.push({ icon: '⏱️', text: `YouTube videos <b>${DURATION_BUCKETS.find((c) => c.key === bdur.key).label}</b> long do best (${bdur.lift.toFixed(1)}×, ${bdur.n} videos).` });
  const topWords = an.words.filter((g) => g.n >= 3 && g.lift >= 1.3).sort((a, b) => b.lift - a.lift).slice(0, 5);
  if (topWords.length) recs.push({ icon: '💡', text: `Topics that pull above average: ${topWords.map((g) => `<b>${g.key}</b> (${g.lift.toFixed(1)}×)`).join(', ')}.` });
  const topTags = an.hashtags.filter((g) => g.n >= 3 && g.lift >= 1.3).slice(0, 4);
  if (topTags.length) recs.push({ icon: '🏷️', text: `Hashtags on your best posts: ${topTags.map((g) => `<b>${g.key}</b>`).join(' ')}.` });
  if (!recs.length) recs.push({ icon: 'ℹ️', text: 'No clear winner yet: formats, days and times perform about the same. Keep posting and check back as more data comes in.' });
  return recs;
}
