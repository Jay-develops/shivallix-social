// Lead research rules: no AI, no search engine, no laptop. Used by research.mjs every morning after the finder.
// The design comes from the same word rules the demo page itself uses (shivallix.in/assets/demo-types.js and
// demo-content.js, fetched fresh each run), applied to the business NAME and its map CATEGORY separately.
// A lead is only made ready when the two don't disagree: on 9 Dec 2026 a box cricket turf listed as an "Arcade"
// got a wedding site, so a category alone never overrides the name, and a clash leaves the lead for a person.

/** Loads the live demo rules from the website, so this always matches what the demo page shows. */
export async function loadLib(site = 'https://shivallix.in', tools = 'https://tools.shivallix.in') {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`could not load ${u} (${r.status})`); return r.text(); };
  const asModule = src => import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const types = await asModule(await get(site + '/assets/demo-types.js'));
  const content = await asModule(await get(site + '/assets/demo-content.js'));
  const designs = await asModule(await get(tools + '/assets/demo-designs.js'));
  const ids = new Set(designs.DESIGNS.map(d => d.id));
  if (!types.pick || !types.typeById || !content.contentFor || !ids.size) throw new Error('the demo rules did not load as expected');
  return { pick: types.pick, typeById: types.typeById, contentFor: content.contentFor, ids, labelOf: id => (designs.DESIGNS.find(d => d.id === id) || {}).label || id };
}

const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
// Map categories that say nothing about what the business sells.
const VAGUE = /^(business|store|shop|service|company|local business|professional services?|establishment|point of interest|other)$/i;

const WEAK = new Set(['shop', 'maker']);
const FOOD = new Set(['restaurant', 'cafe', 'bakery', 'caterer', 'bar']);
// When name and category name two different designs, only these clashes have a safe answer; any other clash waits for a person.
function settle(n, c) {
  if (FOOD.has(n) && FOOD.has(c)) return ['cafe', 'bakery', 'bar'].includes(n) ? n : c;   // "Tawaa Ice Cream" listed as "Casual eatery": the name is sharper
  if (n === 'clinic' && c === 'spa') return n;   // "Homeopathy Healing Centre" listed as "alternative medicine"
  if (n === 'optical' && c === 'clinic') return n;
  return '';
}
const SAFE_CAT = new Set(['restaurant', 'cafe', 'bakery', 'bar', 'caterer', 'dentist', 'pharmacy', 'salon', 'gym', 'optical', 'florist', 'grocery',
  'clinic', 'hotel', 'jeweller', 'spa', 'car', 'tattoo', 'photo', 'coaching', 'preschool', 'pets', 'lawyer', 'ca', 'boutique', 'shoes', 'cosmetics', 'menswear']);
const EXTRA = [
  ['sports', 'Turf & box cricket', /\bturf\b|box cricket|cricket (ground|arena|box)|futsal/],
  ['sports', 'Bicycle shop', /\bbi?cycles?\b|cycle (world|store|shop|point|house|mart)|\bbike shop/],
  ['clinic', 'Physiotherapy', /chiropract|physio|physical therap/],
  ['clinic', 'Homeopathy & Ayurveda', /homeo|ayurved|naturopath|panchakarma|\bcharak\b/],
  ['realestate', 'Housing developer', /\bdevelopers?\b|\bbuilders?\b|infra(structure)?\b/],
  ['electronics', 'Electronic parts', /electronic (component|part)|\bcomponents?\b|spares? parts? electronic/],
];

/** What to do with one lead: { design, what, label } when the rules are sure, else { unsure: 'why' }. */
export function decide(p, lib) {
  const name = clean(p.name), cat = clean(p.category || String(p.note || '').split('·')[0]);
  const us = String(p.country || '').toUpperCase() !== 'IN';
  let byName = lib.pick(name), byCat = cat && !VAGUE.test(cat) ? lib.pick(cat) : null;
  // Clear words the demo rules don't know ("Cycle World", "XYZ Turf") still say what the business is.
  if (!byName) { const x = EXTRA.find(([, , re]) => re.test(name.toLowerCase())); if (x) byName = lib.typeById(x[0]); }
  // "Shop", "maker" say little: "Omitrashop" is a kurti boutique, a "Warehouse or Wholesale Store" sells electronic parts.
  if (byName && byCat && WEAK.has(byName.id) && !WEAK.has(byCat.id)) byName = null;
  if (byName && byCat && WEAK.has(byCat.id) && !WEAK.has(byName.id)) byCat = null;
  let type;
  if (byName && byCat && byName.id !== byCat.id) {
    const win = settle(byName.id, byCat.id);
    if (!win) return { unsure: `name says ${byName.id}, map says ${byCat.id}` };
    type = win === byName.id ? byName : byCat;
  } else type = byName || byCat;    // agree, or only one of them says anything (the other is missing, vague or unknown)
  if (!type) return { unsure: 'no design rule matches the name or the category' };
  // The name says nothing: trust the map category only where map categories are dependable. A "game zone" listed as a
  // shop or a coworking space listed as "real estate service" is how a turf got a wedding site (9 Dec 2026).
  if (!byName && !SAFE_CAT.has(type.id)) return { unsure: `only the map category ("${cat}") says ${type.id}, which is often wrong` };
  // An eye surgeon's clinic is not a glasses shop ("My Vision Eye Care", "Jyot Eye Hospital").
  if (type.id === 'optical' && /clinic|hospital|surgeon|ophthalm|lasik|cataract|retina/i.test(cat + ' ' + name)) type = lib.typeById('clinic');
  // The closer look (pizza place, barber, ice cream…), chosen by the same words the demo page would use.
  // The category's words first: "Grilled!" is a vegan restaurant, not a grill.
  const text = cat + ' ' + name, byCatLook = cat ? lib.contentFor(type.id, cat, us).own || {} : {};
  const own = byCatLook.label ? byCatLook : lib.contentFor(type.id, text, us).own || {};
  let design = own.label ? type.id + '/' + own.label : type.id;
  // Looks the demo page never guesses (added 9 Dec 2026 for leads a person had looked up), matched here on clear words only.
  const extra = EXTRA.find(([of, , re]) => of === type.id && re.test(text.toLowerCase()));
  if (extra) design = type.id + '/' + extra[1];
  if (!lib.ids.has(design)) design = type.id;
  if (!lib.ids.has(design)) return { unsure: 'no design called ' + design };
  const label = own.label || type.label || type.id;
  const what = clean(label).slice(0, 40);
  return { design, what: what.length >= 3 ? what : clean(cat).slice(0, 40) || 'Local business', label: lib.labelOf(design), byName: byName && byName.id, byCat: byCat && byCat.id,
    from: byName && byCat ? (byName.id === byCat.id ? 'both' : type === byName ? 'name' : 'cat') : byName ? 'name' : 'cat' };
}

/** 5-6 lines of what the listing itself says. Nothing guessed: it names where each fact came from. */
export function briefOf(p, d, siteTries) {
  const cat = clean(p.category || String(p.note || '').split('·')[0]) || 'no category';
  const area = clean(p.address) ? clean(p.address) + (p.city ? ', ' + p.city : '') : clean(p.city) || 'not listed';
  const reach = p.instagram && !p.phone && !p.email ? `Reached by Instagram (@${p.instagram}); no phone or email listed.`
    : String(p.country || '').toUpperCase() === 'IN' ? 'Reached on WhatsApp (an Indian mobile number is listed).'
    : p.email ? 'Reached by email (an email address is listed).' : 'A phone number is listed.';
  const site = p.siteIssue ? `Its listed website is broken: ${p.siteIssue}.`
    : p.siteOld ? `Its listed website works but is old: ${p.siteOld}. The demo shows how a new one could look.`
    : `No website on the map listing; ${siteTries} web address${siteTries === 1 ? '' : 'es'} made from its name and email were tried and none opened with its name.`;
  const why = d.from === 'both' ? `the name and the map category both point to ${d.label}`
    : d.from === 'name' && d.byCat ? `the name points to ${d.label}, a closer fit than the map's "${d.byCat}"`
    : d.from === 'name' ? `the name points to ${d.label} (the map category is not specific)`
    : d.byName ? `the map category points to ${d.label}, a closer fit than the name's "${d.byName}"`
    : `the map category points to ${d.label} and the name does not say otherwise`;
  return [
    `${clean(p.name)} is listed as "${cat}" (${clean(p.sourceData) || 'map data'}).`,
    `Address on the listing: ${area}.`,
    reach,
    site,
    `Demo design picked by rules: ${why}.`,
    'Looked up by the morning job, not a person: nothing here was checked on Google.',
  ].join('\n');
}

/* ── is there an own website the map doesn't list? Try the addresses its name and email point to. ── */
const STOP = new Set(['the', 'and', 'of', 'for', 'shop', 'store', 'pvt', 'ltd', 'llc', 'inc', 'co', 'by', 'at', 'in', 'a', 'an', 'new', 'best']);
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean);
const FREE = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|rediffmail|protonmail|zoho)\./i;

export function siteGuesses(p) {
  const w = words(p.name), all = w.join(''), core = w.filter(x => !STOP.has(x)).join('');
  const city = words(p.city).join(''), india = String(p.country || '').toUpperCase() === 'IN';
  const stems = new Set([all, core, core && city ? core + city : ''].filter(s => s && s.length >= 5 && s.length <= 40));
  const [local, host] = String(p.email || '').toLowerCase().split('@');
  if (host && FREE.test(host) && /^[a-z0-9-]{5,40}$/.test(local)) stems.add(local.replace(/[^a-z0-9]/g, ''));
  const tlds = india ? ['com', 'in', 'co.in'] : ['com'];
  return [...stems].flatMap(s => tlds.map(t => s + '.' + t)).slice(0, 8);
}

const PARKED = /(domain|this site) (is|may be) for sale|buy this domain|domain for sale|hugedomains|sedoparking|parkingcrew|bodis\.com|afternic|dan\.com|this domain has expired|domain has expired|godaddy|namecheap parking|future home of|coming soon|under construction|account suspended|index of \/|welcome to nginx|apache2 .{0,20}default page/i;
async function opens(host, nameWords, places, ms = 6000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch('https://' + host, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ShivallixSiteCheck/1.0; +https://shivallix.in)' } });
    if (!r.ok) return false;
    const html = (await r.text()).slice(0, 300000), text = html.toLowerCase();
    if (html.length < 1500 || PARKED.test(text.slice(0, 20000))) return false;
    // It must be theirs: their name on the page, not a different business that owns a similar address.
    const flat = text.replace(/[^a-z0-9]+/g, '');
    const hits = nameWords.filter(x => flat.includes(x)).length;
    // ...and their city or postcode: "grilled.com" and a Swastik Emporium in another town are someone else.
    return hits >= Math.min(2, nameWords.length) && places.some(x => flat.includes(x));
  } catch { return false; } finally { clearTimeout(t); }
}

/** { url } of an own website found, or { tries } when none opened. */
export async function findOwnSite(p) {
  const hosts = siteGuesses(p), nameWords = words(p.name).filter(x => x.length >= 3 && !STOP.has(x));
  if (!nameWords.length) return { tries: 0 };
  const places = [words(p.city).join(''), ...(String(p.address || '').match(/\b\d{5,6}\b/g) || [])].filter(x => x.length >= 4);
  if (!places.length) return { tries: 0 };
  // All at once: most guesses don't exist and fail fast, the slow ones would otherwise add up.
  const ok = await Promise.all(hosts.map(h => opens(h, nameWords, places)));
  const i = ok.indexOf(true);
  return i >= 0 ? { url: 'https://' + hosts[i], tries: hosts.length } : { tries: hosts.length };
}
