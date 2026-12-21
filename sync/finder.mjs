// Morning lead finder: adds local businesses to the Shivallix send queue (Firestore `prospects`, status
// "to-contact", source "auto-finder"). Two kinds of lead:
//   1. no website of their own (none listed, or only a Facebook/Instagram page);
//   2. a website that's broken: down, expired domain, "for sale", suspended, security warning, server error;
//   3. (kind "old") a website that works but is clearly dated: no phone layout, Flash/frames, or no https plus an old ©.
// Runs every morning at 07:00 IST in GitHub Actions (.github/workflows/finder.yml). Settings: Firestore
// settings/autofinder, edited in the panel (tools.shivallix.in → Find leads → "Every morning").
//
// Sources (all free):
//   - Overture Maps "places" (overturemaps.org): monthly release on a public bucket, no account. Mostly
//     CDLA-Permissive-2.0; records come mainly from public Facebook business pages, Microsoft and Foursquare.
//   - Foursquare OS Places (Apache-2.0) via Hugging Face, once a read token is saved in the panel (fsq.mjs).
//   - The broken-website check opens each listed homepage once, like a visitor (sitecheck.mjs).
// Each prospect keeps `sourceData` for attribution. "No website" means none is listed: glance before sending.
//
// India: keeps businesses with an Indian mobile number (WhatsApp); landlines are skipped.
// Other countries: keeps businesses with an email address (the International tab sends email).
//
// This repo is public, so the Actions log shows counts only: never names, numbers, emails or websites.
// Each target is its own list: "Restaurants · Houston · Website broken". Prospects keep `target` + `targetLabel`, so the panel
// can show replies per target.
// Local dry run (no database): node finder.mjs --dry [--targets '[{"city":"Houston","country":"US","niche":"restaurants","kind":"both","perDay":10}]']
// (HF_TOKEN=… for Foursquare)
const DRY = process.argv.includes('--dry');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const admin = DRY ? null : (await import('firebase-admin')).default;
const { DuckDBInstance } = await import('@duckdb/node-api');
const { checkSites, checkOld } = await import('./sitecheck.mjs');
const { loadFsq } = await import('./fsq.mjs');
const { NICHES, KINDS, OFFER, EXTRA_TAX, INDIAN_NAME } = await import('./niches.mjs');

// Targets (settings/autofinder.targets) say city, niche (niches.mjs), lead kind and how many a morning.
const DEFAULTS = { on: true, minConfidence: 0.5, targets: [
  { city: 'Ahmedabad', country: 'IN', niche: 'all', kind: 'nosite', perDay: 25 },
  { city: 'Ahmedabad', country: 'IN', niche: 'all', kind: 'broken', perDay: 10 },
] };

// Indian STD codes that look like mobile numbers (start 6–9). "+91 79 2xxx xxxx" in Ahmedabad is a landline.
const STD = { ahmedabad: '79', gandhinagar: '79', bengaluru: '80', bangalore: '80', patna: '612', nagpur: '712', indore: '731', bhopal: '755',
  ranchi: '651', bhubaneswar: '674', cuttack: '671', jamshedpur: '657', gaya: '631', mysuru: '821', mysore: '821', mangaluru: '824',
  mangalore: '824', hubli: '836', belagavi: '831', visakhapatnam: '891', vijayawada: '866', guntur: '863', warangal: '870',
  raipur: '771', bhilai: '788', durg: '788', bilaspur: '7752', gwalior: '751', jabalpur: '761', ujjain: '734', sagar: '7582', satna: '7672', rewa: '7662',
  ratlam: '7412', dewas: '7272', amravati: '721', akola: '724', chandrapur: '7172', muzaffarpur: '621', bhagalpur: '641', darbhanga: '6272',
  bokaro: '6542', rourkela: '661', sambalpur: '663', tirupati: '877', nellore: '861', rajahmundry: '883', kakinada: '884', kurnool: '8518',
  anantapur: '8554', kadapa: '8562', karimnagar: '878', nizamabad: '8462', khammam: '8742', tumakuru: '816', tumkur: '816', udupi: '820',
  dharwad: '836', davanagere: '8192', ballari: '8392', bellary: '8392', kalaburagi: '8472', gulbarga: '8472', shivamogga: '8182', shimoga: '8182',
  vijayapura: '8352', bijapur: '8352' };

const low = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const phoneKey = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
const pretty = c => { const s = String(c || 'business').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
// Indian mobile in "+91 98765 43210" form, or '' (landlines and odd numbers are dropped).
function indianMobile(raw, city) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d[0] === '0') d = d.slice(1);
  if (d.length !== 10 || !/^[6-9]/.test(d)) return '';
  const std = STD[low(city)];
  if (std && d.startsWith(std) && /[2-6]/.test(d[std.length])) return '';
  return '+91 ' + d.slice(0, 5) + ' ' + d.slice(5);
}
const goodEmail = e => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(e || '').trim()) && !/example\.|noreply|no-reply/i.test(e);
// Links that are a social or listing page rather than the business's own website.
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|wa\.me|whatsapp\.com|linktr\.ee|linkin\.bio|justdial\.com|indiamart\.com|sulekha\.com|tradeindia\.com|business\.site|sites\.google\.com|youtube\.com|x\.com|twitter\.com|linkedin\.com|zomato\.com|swiggy\.com|magicpin\.in|practo\.com|g\.page|goo\.gl|maps\.app\.goo\.gl|bit\.ly|dotpe\.in|mydukaan\.io|wixsite\.com|blogspot\.com|yelp\.com|booksy\.com|vagaro\.com|styleseat\.com|square\.site|squareup\.com|opentable\.com|doordash\.com|ubereats\.com|grubhub\.com|tripadvisor\.com|tripadvisor\.in|zocdoc\.com|healthgrades\.com|thumbtack\.com|nextdoor\.com|google\.com|tiktok\.com|pinterest\.com)$/i;
// Addresses anyone can have: sharing one of these says nothing about two businesses being the same company.
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|icloud|me|mac|protonmail|proton|rediffmail|zoho|mail|gmx|comcast|att|sbcglobal|verizon|bellsouth|cox|charter|earthlink)\.[a-z.]+$/i;
const mailHost = e => String(e || '').split('@')[1]?.trim().toLowerCase() || '';
const hostOf = u => { try { return new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const isSocial = u => SOCIAL.test(hostOf(u));
// The Instagram username / Facebook page (username or number) in a social link, for the DM sender.
const IG_SKIP = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'accounts', 'direct', 'tv']);
const FB_SKIP = new Set(['sharer', 'sharer.php', 'share', 'groups', 'events', 'watch', 'marketplace', 'people', 'hashtag', 'login', 'dialog', 'plugins', 'photo', 'photo.php', 'story.php', 'permalink.php']);
const igOf = u => { const m = /instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(u || ''); return m && !IG_SKIP.has(m[1].toLowerCase()) ? m[1] : ''; };
const fbOf = u => {
  let m = /facebook\.com\/profile\.php\?id=(\d+)/i.exec(u || ''); if (m) return m[1];
  m = /(?:facebook|fb)\.com\/(?:pages\/[^/\s]+\/)?([A-Za-z0-9.\-_]{2,100})/i.exec(u || '');
  return m && !FB_SKIP.has(m[1].toLowerCase()) ? m[1] : '';
};
const siteKey = u => hostOf(u);
// Foursquare categories that aren't website clients (government, outdoors, transport, big institutions, worship).
const FSQ_SKIP = /Community and Government|Landmarks and Outdoors|Travel and Transportation > (?!Lodging)|Hospital|School|College|University|Bank|ATM|Temple|Church|Mosque|Gurdwara|Place of Worship|Residential|Office Building|Parking|Fuel Station|Gas Station|Government|Shopping Mall|Shopping Plaza|Tennis Court|Stadium|Playground|Park$|Sports Club|Public Toilet/i;
const sqlStr = s => "'" + String(s).replace(/'/g, "''") + "'";

/* ── latest Overture release ── */
async function latestRelease() {
  const r = await fetch('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/');
  const xml = await r.text();
  const all = [...xml.matchAll(/<Prefix>release\/(\d{4}-\d{2}-\d{2}\.\d+)\/<\/Prefix>/g)].map(m => m[1]).sort();
  if (!all.length) throw new Error('could not list Overture releases');
  return all[all.length - 1];
}

/* ── the city's map box (OpenStreetMap Nominatim: one lookup, then saved in the settings) ── */
async function cityBox(city, country) {
  const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=' + country.toLowerCase() + '&q=' + encodeURIComponent(city);
  const r = await fetch(u, { headers: { 'User-Agent': 'shivallix-lead-finder/1.0 (github.com/Jay-develops/shivallix-social)' } });
  // Busy or rate-limited is not "no such city": say so, and tomorrow's run looks the city up again.
  if (!r.ok) throw Object.assign(new Error(`The map lookup for "${city}" did not answer (${r.status}). It is tried again on the next run.`), { soft: true });
  const j = await r.json().catch(() => []);
  if (!j[0]) throw Object.assign(new Error(`Could not find the city "${city}" on the map. Check the spelling in the panel.`), { soft: true });
  const [s, n, w, e] = j[0].boundingbox.map(Number);
  return { s, n, w, e, key: low(city) + '|' + country };
}

/* ── run ── */
let db = null;
if (!DRY) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret in the GitHub repo.'); process.exit(1); }
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  db = admin.firestore();
}
const ref = db && db.doc('settings/autofinder');
const saved = ref ? ((await ref.get()).data() || {}) : {};
const s = { ...DEFAULTS, ...saved };
const hfToken = process.env.HF_TOKEN || s.hfToken || '';
const reason = process.env.RUN_REASON || 'schedule';
// ONLY_TARGETS (workflow input "only"): comma-separated target ids, to run just those (e.g. new targets, mid-day).
const onlyIds = String(process.env.ONLY_TARGETS || '').split(',').map(x => x.trim()).filter(Boolean);
// One scheduled run a day (India time). The clock (appscript/Code.gs) starts this job at 07:00 IST and once more
// 20 minutes later, and GitHub's own timer, which can be hours late, is only a backup: a later start the same day
// redoes just the targets that failed, and does nothing when the morning run was complete.
const istDay = d => new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
const doneToday = new Set(reason === 'schedule' && !onlyIds.length && !DRY
  ? (Array.isArray(saved.history) ? saved.history : []).filter(r => r && r.reason === 'schedule' && r.at && istDay(r.at) === istDay(Date.now()))
    .flatMap(r => (r.targets || []).filter(c => c.id && !c.error).map(c => c.id)) : []);
const allTargets = normalizeTargets(arg('targets') ? JSON.parse(arg('targets')) : s).filter(t => !onlyIds.length || onlyIds.includes(t.id));
const targets = allTargets.filter(t => !doneToday.has(t.id));

if (!s.on && reason === 'schedule') { console.log('Morning finder is switched off in the panel. Nothing to do.'); process.exit(0); }
if (allTargets.length && !targets.length) { console.log('The morning run already finished today. Nothing to do.'); process.exit(0); }
if (doneToday.size) console.log(`Second start today: only the ${targets.length} target(s) that did not finish this morning.`);

const started = Date.now();
// Every field is set on every run: lastRun is saved with merge, so a field left out would keep the previous run's
// value (an old Foursquare error stayed on a run where Foursquare worked).
const run = { at: new Date().toISOString(), source: 'overture', reason, found: 0, hot: 0, added: 0, broken: 0, old: 0, checked: 0, skippedSaved: 0, targets: [], error: '',
  release: '', seconds: 0, fsqRelease: '', fsqCached: false, fsqSkipped: 0, fsqError: '' };
const boxes = { ...(saved.boxes || {}) };
const siteCursor = { ...(saved.siteCursor || {}) };
let failed = false;

// skip anything already in prospects (same place id, phone, email, website, or same name in the same city)
const phones = new Set(), names = new Set(), mails = new Set(), ids = new Set(), sites = new Set(), igs = new Set();
if (db) {
  const snap = await db.collection('prospects').select('phone', 'name', 'city', 'email', 'overtureId', 'placeId', 'website', 'instagram').get();
  snap.forEach(d => {
    const x = d.data(), k = phoneKey(x.phone);
    if (k) phones.add(k);
    if (x.email) mails.add(low(x.email));
    if (x.overtureId) ids.add(x.overtureId);
    if (x.placeId) ids.add(x.placeId);
    if (x.website && !isSocial(x.website)) sites.add(siteKey(x.website));   // a listing page (Yelp…) is not "their" website
    if (x.instagram) igs.add(low(x.instagram));
    names.add(low(x.name) + '|' + low(x.city));
  });
}
// Same Instagram account = same business, also when its map ID or the spelling of its name changed between releases.
const seen = p => ids.has(p.id) || (p.phone && phones.has(phoneKey(p.phone))) || (p.email && mails.has(low(p.email))) ||
  (p.url && sites.has(siteKey(p.url))) || (p.ig && igs.has(low(p.ig))) || names.has(low(p.name) + '|' + low(p.city));
const remember = p => { ids.add(p.id); if (p.phone) phones.add(phoneKey(p.phone)); if (p.email) mails.add(low(p.email)); if (p.url) sites.add(siteKey(p.url)); if (p.ig) igs.add(low(p.ig)); names.add(low(p.name) + '|' + low(p.city)); };

let con = null;
const lookedUp = new Set();
try {
  run.release = await latestRelease();
  con = await (await DuckDBInstance.create(':memory:')).connect();
  await con.run("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';");
  for (const t of targets) {
    // A failed lookup is tried again every run (once per run): one busy answer used to switch the city off for good.
    if ((!boxes[t.bk] || boxes[t.bk].error) && !lookedUp.has(t.bk)) {
      lookedUp.add(t.bk);
      boxes[t.bk] = await cityBox(t.city, t.country).catch(e => ({ error: e.message })); await new Promise(r => setTimeout(r, 1100));
    }
  }
} catch (e) { run.error = String(e.message || e).slice(0, 300); failed = true; }

// Foursquare: optional, once a Hugging Face token is saved in the panel. Problems here never stop the Overture part.
let fsqOk = false;
if (con && hfToken) {
  try {
    const okBoxes = [...new Set(targets.map(t => t.bk))].map(k => boxes[k]).filter(b => b && !b.error);
    const f = await loadFsq(con, hfToken, okBoxes);
    run.fsqRelease = f.release; run.fsqCached = f.cached; run.fsqSkipped = f.skipped || 0; fsqOk = true;
  } catch (e) { run.fsqError = String(e.message || e).replace(/hf_[A-Za-z0-9]+/g, 'hf_…').replace(/^Serialization Error: Failed to parse JSON string: /, '')
      .split('https://huggingface.co/datasets/foursquare/fsq-os-places/resolve/main/release/').join('').slice(0, 200); }
} else run.fsqError = hfToken ? '' : 'no Hugging Face token yet';

/* Everything reachable in one city, read once and shared by that city's targets. */
const cityCache = {};
// How many places in the city use each Instagram / Facebook page (worked out once per city).
const PAGE_USES = new WeakMap();
function pageUses(d) {
  if (PAGE_USES.has(d)) return PAGE_USES.get(d);
  // Counted by business name: the same business listed by both Overture and Foursquare is one user of its page, not two.
  const who = new Map(), add = (k, p) => { if (!who.has(k)) who.set(k, new Set()); who.get(k).add(low(p.name)); };
  for (const p of [...d.noSite, ...d.withSite]) {
    if (p.ig) add('i:' + p.ig.toLowerCase(), p);
    if (p.fb) add('f:' + p.fb.toLowerCase(), p);
  }
  const m = new Map([...who].map(([k, v]) => [k, v.size]));
  PAGE_USES.set(d, m);
  return m;
}

async function cityData(t) {
  if (cityCache[t.bk]) return cityCache[t.bk];
  const box = boxes[t.bk];
  if (!box || box.error) throw Object.assign(new Error((box && box.error) || 'city not found'), { soft: true });
  const india = t.country === 'IN';
  // the contact we can use: India → a mobile number (WhatsApp); elsewhere → an email address
  const contact = (phonesRaw, emailsRaw) => {
    const emails = (emailsRaw || []).filter(goodEmail);
    const phone = india ? (phonesRaw || []).map(x => indianMobile(x, t.city)).find(Boolean) || '' : String((phonesRaw || [])[0] || '');
    return (india ? phone : emails.length) ? { phone, email: emails[0] || '' } : null;
  };
  const noSite = [], withSite = [];
  let found = 0, fsq = 0;
  const sort = (p, webs) => {
    const real = (webs || []).filter(w => w && !isSocial(w));
    // A company email (info@theirname.com) means a website at that domain even when the map lists none. Such a place
    // goes to the website check like any listed site, never to the "no website" list (they got demos they didn't need).
    const mh = mailHost(p.email);
    if (!real.length && mh && !FREE_MAIL.test(mh)) real.push('https://' + mh);
    if (!p.social) p.social = (webs || []).find(isSocial) || '';
    if (real.length) withSite.push({ ...p, url: real[0] }); else noSite.push(p);
  };
  await con.run(`CREATE OR REPLACE TABLE p AS SELECT id, names.primary AS name, basic_category AS cat, taxonomy.primary AS tax, taxonomy.alternates AS alts,
      phones, emails, socials, websites, confidence, brand.names.primary AS brand, brand.wikidata AS wikidata,
      addresses[1].freeform AS street, addresses[1].postcode AS postcode, list_distinct(list_transform(sources, lambda x: x.dataset)) AS ds
    FROM read_parquet('s3://overturemaps-us-west-2/release/${run.release}/theme=places/type=place/*')
    WHERE bbox.xmin BETWEEN ${box.w} AND ${box.e} AND bbox.ymin BETWEEN ${box.s} AND ${box.n}
      AND (addresses[1].country IS NULL OR addresses[1].country = ${sqlStr(t.country)})
      AND (operating_status IS NULL OR operating_status = 'open') AND (len(phones) > 0 OR len(emails) > 0 OR len(socials) > 0)`);
  // chains: a brand, or the same name 3+ times in the city. Their names are kept, so Foursquare's copy of the same outlet is dropped too.
  const chainWhere = `brand IS NOT NULL OR wikidata IS NOT NULL OR lower(trim(name)) IN (SELECT lower(trim(name)) FROM p GROUP BY 1 HAVING count(*) >= 3)`;
  const chainNames = new Set((await con.runAndReadAll(`SELECT DISTINCT lower(trim(name)) AS n FROM p WHERE name IS NOT NULL AND (${chainWhere})`)).getRowObjectsJson().map(r => r.n));
  await con.run(`DELETE FROM p WHERE ${chainWhere}`);
  const rows = (await con.runAndReadAll(`SELECT * FROM p WHERE name IS NOT NULL AND (cat IN (${NICHES.all.ov.map(sqlStr).join(',')}) OR tax IN (${EXTRA_TAX.map(sqlStr).join(',')}))
    AND confidence >= ${Number(s.minConfidence) || 0} ORDER BY id`)).getRowObjectsJson();
  found += rows.length;
  for (const r of rows) {
    const socials = (r.socials || []).map(String);
    const ig = socials.map(igOf).find(Boolean) || '', fb = socials.map(fbOf).find(Boolean) || '';
    // no WhatsApp mobile / email: still a lead for Instagram / Facebook DMs when it has one of those
    const k = contact(r.phones, r.emails) || (ig || fb ? { phone: '', email: '', dmOnly: true } : null); if (!k) continue;
    const name = String(r.name).trim();
    sort({ id: r.id, idField: 'overtureId', name, city: t.city, ovCat: r.cat, tax: r.tax || '', cat: pretty(r.cat), ...k, ig, fb,
      social: ig ? 'https://www.instagram.com/' + ig : socials[0] || '',
      conf: Number(r.confidence) || 0, street: String(r.street || '').replace(/\s+/g, ' ').trim(), postcode: r.postcode || '',
      indian: /indian/i.test(r.tax || '') || (r.alts || []).some(a => /indian/i.test(a)) || INDIAN_NAME.test(name),
      src: ['Overture Maps', ...(r.ds || []).filter(d => d !== 'Overture')].join(', ') }, r.websites);
  }
  if (fsqOk) {
    const frows = (await con.runAndReadAll(`SELECT * FROM fsq WHERE latitude BETWEEN ${box.s} AND ${box.n} AND longitude BETWEEN ${box.w} AND ${box.e}
      AND name IS NOT NULL AND (date_refreshed IS NULL OR date_refreshed >= '2023-01-01') AND (country IS NULL OR country = ${sqlStr(t.country)})
      ORDER BY fsq_place_id`)).getRowObjectsJson();
    const recent = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    // chains on the Foursquare side: the same name 3+ times there, or a name Overture already marked as a chain
    const fsqCount = new Map();
    for (const r of frows) { const n = low(r.name); fsqCount.set(n, (fsqCount.get(n) || 0) + 1); }
    for (const r of frows) {
      const label = String((r.fsq_category_labels || [])[0] || '');
      if (!label || FSQ_SKIP.test(label)) continue;
      if (fsqCount.get(low(r.name)) >= 3 || chainNames.has(low(r.name))) continue;
      const ig = /^[A-Za-z0-9._]{1,30}$/.test(String(r.instagram || '').replace(/^@/, '')) ? String(r.instagram).replace(/^@/, '') : '';
      const fb = /^\d{5,25}$/.test(String(r.facebook_id || '')) ? String(r.facebook_id) : '';
      const k = contact([r.tel], [r.email]) || (ig || fb ? { phone: '', email: '', dmOnly: true } : null); if (!k) continue;
      fsq++;
      const name = String(r.name).trim();
      const social = ig ? 'https://www.instagram.com/' + ig : fb ? 'https://www.facebook.com/' + fb : '';
      sort({ id: 'fsq:' + r.fsq_place_id, idField: 'placeId', name, city: t.city, fsqLabel: label, cat: label.split('>').pop().trim(), ...k, ig, fb, social,
        conf: 0.6, street: String(r.address || '').trim(), postcode: r.postcode || '', src: 'Foursquare OS Places',
        indian: /Indian/i.test(label) || INDIAN_NAME.test(name), isNew: !!(r.date_created && r.date_created >= recent) }, r.website ? [r.website] : []);
    }
    found += fsq;
  }
  // Chains whose outlets carry different names (an optician listed under each doctor's name): 3+ places in the city
  // on the same company website or the same company email domain. Gmail and other free mail never count.
  const hostUses = new Map(), mailUses = new Map(), bump = (m, k, p) => { if (!k) return; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(low(p.name)); };
  for (const p of [...noSite, ...withSite]) { bump(hostUses, p.url ? siteKey(p.url) : '', p); const h = mailHost(p.email); if (h && !FREE_MAIL.test(h)) bump(mailUses, h, p); }
  const chain = p => (p.url && (hostUses.get(siteKey(p.url)) || { size: 0 }).size >= 3) || ((mailUses.get(mailHost(p.email)) || { size: 0 }).size >= 3);
  // (no push(...keep): on a state-sized area that many arguments overflow the call stack)
  for (const list of [noSite, withSite]) { let n = 0; for (const p of list) if (!chain(p)) list[n++] = p; list.length = n; }
  // recently listed on Foursquare counts a little (a new listing is not always a new business)
  noSite.sort((a, b) => (b.conf + (b.isNew ? 0.2 : 0)) - (a.conf + (a.isNew ? 0.2 : 0)));
  return (cityCache[t.bk] = { noSite, withSite, found, fsq });
}
const inNiche = (p, n) => (p.ovCat ? (n.tax ? n.tax.includes(p.tax) : n.ov.includes(p.ovCat)) : n.fsq.test(p.fsqLabel || ''));
// Jay's rule (8 Dec 2026): never contact hotels or motels in Texas. Other states are fine.
// A US postcode decides; without one, a city whose centre is inside Texas's outline counts as Texas.
const LODGING = /hotel|motel|lodg|hostel|resort|bed.and.breakfast|guest.?house|\binns?\b|\bsuites\b/i;
function texasHotel(p, t) {
  if (t.country !== 'US' || ![p.name, p.ovCat, p.tax, p.fsqLabel].some(x => LODGING.test(x || ''))) return false;
  const zip = (String(p.postcode || '').match(/^\s*(\d{5})/) || [])[1];
  if (zip) return /^(7[5-9]|885|733)/.test(zip);
  const b = boxes[t.bk], y = (b.s + b.n) / 2, x = (b.w + b.e) / 2;
  return y > 25.8 && y < 36.6 && x > -106.7 && x < -93.5;
}
// The agency / partner offers: anyone in the niche we can reach (website or not), never a DM-only page.
const offerKind = k => !!OFFER[k];

for (const t of con ? targets : []) {
  const c = { id: t.id, label: t.label, found: 0, hot: 0, added: 0, broken: 0, old: 0, checked: 0, skippedSaved: 0, error: '' };
  run.targets.push(c);
  try {
    const d = await cityData(t), n = NICHES[t.niche] || NICHES.all;
    const fit = p => inNiche(p, n) && (!t.indian || p.indian) && !texasHotel(p, t);
    const wantNoSite = t.kind === 'broken' || t.kind === 'old' ? 0 : t.kind === 'both' ? Math.ceil(t.perDay / 2) : t.perDay;
    const wantBroken = offerKind(t.kind) ? 0 : t.kind === 'broken' ? t.perDay : t.kind === 'both' ? Math.floor(t.perDay / 2) : 0;
    const wantOld = t.kind === 'old' ? t.perDay : 0;
    // A page shared by several places is a chain or brand (castrol_cars...), not a local owner: never DM it.
    const shared = t.kind === 'dm' ? pageUses(d) : null;
    const ownPage = p => !(p.ig && shared.get('i:' + p.ig.toLowerCase()) > 1) && !(p.fb && shared.get('f:' + p.fb.toLowerCase()) > 1);
    // dm: Instagram only. DMs go from the Shivallix Page / @shivallix, and Facebook doesn't let a Page start a chat.
    const pool = t.kind === 'dm' ? d.noSite.filter(p => fit(p) && p.dmOnly && p.ig && ownPage(p))
      : offerKind(t.kind) ? [...d.withSite, ...d.noSite].filter(p => fit(p) && !p.dmOnly).sort((a, b) => b.conf - a.conf)
      : d.noSite.filter(p => fit(p) && !p.dmOnly && (t.kind !== 'social' || p.social));
    const sitePool = wantBroken || wantOld ? d.withSite.filter(p => fit(p) && !p.dmOnly) : [];
    c.found = pool.length + sitePool.length; c.hot = pool.length;

    /* 1. no website (or only a Facebook/Instagram page): a few of each type in turn */
    const fresh = [];
    if (wantNoSite) {
      const byType = new Map();
      for (const p of pool) { const k = offerKind(t.kind) ? p.tax || p.cat : p.cat; if (!byType.has(k)) byType.set(k, []); byType.get(k).push(p); }
      // One round takes one of each type, starting with a different type each day. A niche can name the types that
      // matter most (`first`, e.g. accountants for referral partners): those open every round and get two picks in it.
      const keys = [...byType.keys()], queues = [...byType.values()];
      const top = keys.map((k, i) => i).filter(i => n.first && n.first.test(keys[i])), rest = keys.map((k, i) => i).filter(i => !top.includes(i));
      const offset = Math.floor(Date.now() / 86400000) % Math.max(1, rest.length);
      const order = [...top, ...top, ...rest.slice(offset), ...rest.slice(0, offset)];
      const pos = queues.map(() => 0);
      while (fresh.length < wantNoSite && queues.some((q, i) => pos[i] < q.length)) {
        for (let i = 0; i < order.length && fresh.length < wantNoSite; i++) {
          const qi = order[i], q = queues[qi];
          while (pos[qi] < q.length) { const p = q[pos[qi]++]; if (seen(p)) { c.skippedSaved++; continue; } remember(p); fresh.push(p); break; }
        }
      }
    }

    /* 2. a website that's broken: check the next slice of this target's listed websites (a different slice each morning) */
    const broken = [];
    if (wantBroken && sitePool.length) {
      const per = Math.min(400, Math.max(60, wantBroken * 25));
      const start = (siteCursor[t.id] || 0) % sitePool.length;
      const slice = [...sitePool.slice(start), ...sitePool.slice(0, start)].filter(p => !seen(p)).slice(0, per);
      siteCursor[t.id] = (start + per) % sitePool.length;
      const res = await checkSites(slice);
      c.checked = slice.length;
      for (const p of slice) {
        const r = res.get(p.id);
        if (!r || broken.length >= wantBroken) continue;
        if (seen(p)) { c.skippedSaved++; continue; }
        remember(p); broken.push({ ...p, issue: r.issue, issueKind: r.kind });
      }
    }

    /* 3. an old website: the same listed websites, opened once each, kept when clearly dated (sitecheck.mjs checkOld) */
    const old = [];
    if (wantOld && sitePool.length) {
      const per = Math.min(400, Math.max(60, wantOld * 8));
      const start = (siteCursor[t.id] || 0) % sitePool.length;
      const slice = [...sitePool.slice(start), ...sitePool.slice(0, start)].filter(p => !seen(p)).slice(0, per);
      siteCursor[t.id] = (start + per) % sitePool.length;
      const res = await checkSites(slice, { check: checkOld });
      c.checked = slice.length;
      for (const p of slice) {
        const r = res.get(p.id);
        if (!r || old.length >= wantOld) continue;
        if (seen(p)) { c.skippedSaved++; continue; }
        remember(p); old.push({ ...p, oldIssue: r.issue, oldKind: r.kind });
      }
    }

    if (db && (fresh.length || broken.length || old.length)) {
      const batch = db.batch(), now = admin.firestore.FieldValue.serverTimestamp();
      for (const p of [...fresh, ...broken, ...old]) {
        const where = [p.street, p.postcode].filter(Boolean).join(' ').slice(0, 160);
        const offer = OFFER[t.kind] || '', kindOf = offer && p.tax ? pretty(p.tax) : p.cat;
        const what = offer === 'agency' ? 'white-label offer' : offer === 'partner' ? 'referral partner offer' : p.issue ? `website not working: ${p.issue}` : p.oldIssue ? `old website: ${p.oldIssue}` : p.dmOnly ? `${p.ig ? 'Instagram' : 'Facebook'} page only, no website` : p.isNew ? 'listed recently' : p.social ? 'Facebook/Instagram page, no website' : '';
        batch.set(db.collection('prospects').doc(), {
          name: p.name.slice(0, 120), phone: p.phone.slice(0, 30), email: p.email.slice(0, 200), link: p.social.slice(0, 300),
          note: [kindOf, what, where].filter(Boolean).join(' · ').slice(0, 300), status: 'to-contact', ...(offer ? { offer } : {}),
          website: (p.url || '').slice(0, 300), ...(p.issue ? { siteIssue: p.issue, siteIssueKind: p.issueKind, siteCheckedAt: run.at } : {}),
          ...(p.oldIssue ? { siteOld: p.oldIssue, siteOldKind: p.oldKind, siteCheckedAt: run.at } : {}),
          ...(p.ig ? { instagram: p.ig } : {}), ...(p.fb ? { facebook: p.fb } : {}),
          maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' ' + t.city),
          score: offer ? 70 + Math.round(p.conf * 20) : p.issue ? 85 : p.oldIssue ? 80 : Math.min(100, 65 + (p.social ? 10 : 0) + (p.isNew ? 10 : 0) + Math.round(p.conf * 25)),
          source: 'auto-finder', target: t.id, targetLabel: t.label.slice(0, 120), category: kindOf.slice(0, 80), city: t.city, area: '', address: where,
          country: t.country, [p.idField]: p.id, sourceData: p.src.slice(0, 120), createdAt: now, updatedAt: now, by: 'auto-finder',
        });
      }
      await batch.commit();
    }
    c.added = DRY ? 0 : fresh.length;
    c.broken = DRY ? 0 : broken.length;
    c.old = DRY ? 0 : old.length;
    if (DRY && process.env.SHOW_TX) console.error(`Texas hotels blocked: ${[...d.noSite, ...d.withSite].filter(p => texasHotel(p, t)).length}`);   // local checks only
    if (DRY && process.env.SHOW_SITES) console.error(broken.map(b => b.issueKind + ' ' + b.url).join('\n'));   // local checks only
    if (DRY && process.env.SHOW_OFFER) console.error(fresh.map(p => `${p.tax || p.fsqLabel} | ${p.url ? 'site' : 'no site'} | ${p.email ? 'email' : ''} ${p.phone ? 'phone' : ''}`).join('\n'));   // local checks only
    if (DRY && process.env.SHOW_DM) console.error(fresh.filter(p => p.dmOnly).map(p => `${p.cat} | ig:${p.ig} fb:${p.fb}`).join('\n'));   // local checks only
    if (DRY && process.env.SHOW_OLD) console.error(old.map(o => o.oldKind + ' ' + o.url).join('\n'));   // local checks only
    if (DRY) { c.wouldAddOld = old.length; c.wouldAdd = fresh.length; c.wouldAddBroken = broken.length; c.brokenKinds = [...new Set(broken.map(b => b.issueKind))].join(','); }
  } catch (e) {
    c.error = String(e.message || e).slice(0, 200);
    if (!e.soft) failed = true;
  }
  for (const k of ['found', 'hot', 'added', 'broken', 'old', 'checked', 'skippedSaved']) run[k] += c[k];
  console.log(`  target ${run.targets.length} (${t.country}, ${t.niche}, ${t.kind}${t.indian ? ', Indian-run' : ''}): ${c.hot} reachable${offerKind(t.kind) ? "" : " without a website"}, ` +
    `${DRY ? c.wouldAdd : c.added} added; ${c.checked} websites checked, ${DRY ? c.wouldAddBroken + ' broken (' + c.brokenKinds + ')' : c.broken + ' broken added'}` +
    `${t.kind === 'old' ? `, ${DRY ? c.wouldAddOld : c.old} old added` : ''}; ` +
    `${c.skippedSaved} already saved.` + (c.error ? ' Error: ' + c.error : ''));
}
if (!run.error) run.error = run.targets.filter(c => c.error).map(c => `${c.label}: ${c.error}`).join(' · ').slice(0, 300);
run.seconds = Math.round((Date.now() - started) / 1000);
console.log(`Morning finder (Overture ${run.release || '?'}, Foursquare ${fsqOk ? run.fsqRelease + (run.fsqCached ? ' cached' : '') : 'off: ' + run.fsqError}): ` +
  `${run.targets.length} target(s), ${run.added + run.broken + run.old} added to the send queue in ${run.seconds}s.` + (failed ? ' Failed.' : ''));
if (ref) {
  const history = [run, ...(Array.isArray(saved.history) ? saved.history : [])].slice(0, 20);
  // Failed city lookups are not saved (an error saved once was read as "city not found" on every later morning).
  const okBoxes = Object.fromEntries(Object.entries(boxes).filter(([, b]) => b && !b.error));
  await ref.set({ ...(saved.on === undefined ? { on: s.on } : {}), boxes: okBoxes, siteCursor, lastRun: run, history }, { merge: true });
}
if (failed) process.exit(1);

/* Targets: [{ id, city, country, niche, kind, perDay, indian }]. Older settings (one city list + brokenPerDay) still work. */
function normalizeTargets(x) {
  let list = Array.isArray(x) ? x : Array.isArray(x.targets) && x.targets.length ? x.targets : [{ city: x.city || 'Ahmedabad', country: x.country || 'IN', perDay: x.perDay || 25 }];
  if (!Array.isArray(x) && list.every(t => !t.kind)) {   // old format: add the broken-website part as its own target
    const b = Number(x.brokenPerDay ?? 10);
    list = list.flatMap(t => [{ ...t, kind: 'nosite' }, ...(b ? [{ ...t, kind: 'broken', perDay: b, id: (t.id || '') + 'b' }] : [])]);
  }
  return list.filter(t => t && String(t.city || '').trim()).slice(0, 20).map((t, i) => {
    const city = String(t.city).trim().slice(0, 60), country = String(t.country || 'IN').toUpperCase().slice(0, 2);
    let niche = NICHES[t.niche] ? t.niche : 'all', kind = KINDS[t.kind] ? t.kind : 'nosite';
    // "Who" and "Lead kind" go together for the two offers (the panel keeps them in step too): agencies only ever get
    // the agency offer and referral partners the partner offer, so an ordinary business never gets `offer` and an
    // agency never lands in the normal send queue.
    const OFFER_KIND = { agencies: 'agency', partners: 'partner' }, OFFER_NICHE = { agency: 'agencies', partner: 'partners' };
    if (OFFER_KIND[niche]) kind = OFFER_KIND[niche]; else if (OFFER_NICHE[kind]) niche = OFFER_NICHE[kind];
    const indian = !!t.indian && country !== 'IN';
    const id = String(t.id || `${low(city)}-${country}-${niche}-${kind}${indian ? '-in' : ''}-${i}`).replace(/[^a-z0-9-]/gi, '-').slice(0, 60);
    return { id, city, country, niche, kind, indian, perDay: Math.min(50, Math.max(1, Number(t.perDay) || 10)), bk: low(city) + '|' + country,
      label: `${NICHES[niche].label} · ${city} · ${KINDS[kind]}${indian ? ' · Indian-run' : ''}` };
  });
}
