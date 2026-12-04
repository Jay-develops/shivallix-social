// Morning lead finder: adds local businesses with a contact and no website of their own to the Shivallix send
// queue (Firestore `prospects`, status "to-contact", source "auto-finder").
// Runs every morning at 07:00 IST in GitHub Actions (.github/workflows/finder.yml). Settings: Firestore
// settings/autofinder, edited in the panel (tools.shivallix.in → Find leads → "Every morning").
//
// Source: Overture Maps "places" open data (overturemaps.org), a free monthly release on a public bucket. No
// account, key, billing or ID check. Licence: mostly CDLA-Permissive-2.0 (commercial use allowed); the job keeps
// each record's source names in `sourceData` for attribution. Records come mainly from public Facebook business
// pages, Microsoft and Foursquare. "No website" means Overture lists none, so a quick look before sending is wise.
//
// India: keeps businesses with an Indian mobile number (WhatsApp); landlines are skipped.
// Other countries: keeps businesses with an email address (the International tab sends email).
//
// This repo is public, so the Actions log shows counts only: never names, numbers or emails.
// Local dry run (no database): node finder.mjs --dry [--city Austin --country US]
const DRY = process.argv.includes('--dry');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const admin = DRY ? null : (await import('firebase-admin')).default;
const { DuckDBInstance } = await import('@duckdb/node-api');

// Overture "basic_category" values worth a website pitch (hospitals, schools, banks, temples, offices left out).
export const DEFAULT_TYPES = ['restaurant', 'casual_eatery', 'cafe', 'coffee_shop', 'fast_food_restaurant', 'food_and_beverage_store',
  'personal_or_beauty_service', 'personal_care_and_beauty_store', 'wellness_service', 'gym', 'fitness_studio', 'sport_or_fitness_facility',
  'dental_clinic', 'physical_medicine_and_rehabilitation', 'specialized_health_care', 'vision_or_eye_care_clinic',
  'diagnostics_imaging_or_lab_service', 'complementary_and_alternative_medicine', 'real_estate_service', 'fashion_and_apparel_store',
  'event_or_party_service', 'travel_service', 'hotel', 'lodging', 'tutoring_service', 'specialty_school', 'preschool',
  'educational_service', 'design_service', 'printing_service', 'flowers_and_gifts_store', 'home_service', 'automotive_service',
  'professional_service', 'attorney_or_law_firm', 'electronics_store', 'hardware_home_and_garden_store', 'arts_crafts_and_hobby_store',
  'building_or_construction_service', 'b2b_service', 'manufacturer'];
const DEFAULTS = { on: true, targets: [{ city: 'Ahmedabad', country: 'IN', perDay: 25 }], types: DEFAULT_TYPES, perDay: 25, minConfidence: 0.5 };

// Indian STD codes that look like mobile numbers (start 6–9). "+91 79 2xxx xxxx" in Ahmedabad is a landline.
const STD = { ahmedabad: '79', gandhinagar: '79', bengaluru: '80', bangalore: '80', patna: '612', nagpur: '712', indore: '731', bhopal: '755',
  ranchi: '651', bhubaneswar: '674', cuttack: '671', jamshedpur: '657', gaya: '631', mysuru: '821', mysore: '821', mangaluru: '824',
  mangalore: '824', hubli: '836', belagavi: '831', visakhapatnam: '891', vijayawada: '866', guntur: '863', warangal: '870' };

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
if (!Array.isArray(s.types) || !s.types.length) s.types = DEFAULT_TYPES;
// Places to search: settings.targets [{ city, country, perDay }], or the older single city/country.
let targets = Array.isArray(s.targets) && s.targets.length ? s.targets : [{ city: s.city, country: s.country, perDay: s.perDay }];
if (arg('city')) targets = [{ city: arg('city'), country: (arg('country') || 'IN'), perDay: s.perDay }];
targets = targets.filter(t => t && String(t.city || '').trim()).slice(0, 10)
  .map(t => ({ city: String(t.city).trim(), country: String(t.country || 'IN').toUpperCase(), perDay: Math.min(100, Number(t.perDay) || s.perDay || 25) }));
const reason = process.env.RUN_REASON || 'schedule';

if (!s.on && reason === 'schedule') { console.log('Morning finder is switched off in the panel. Nothing to do.'); process.exit(0); }

const started = Date.now();
const run = { at: new Date().toISOString(), source: 'overture', reason, found: 0, hot: 0, added: 0, skippedSaved: 0, cities: [], error: '' };
const boxes = { ...(saved.boxes || {}) };
let failed = false;

// skip anything already in prospects (same Overture id, phone, email, or same name in the same city)
const phones = new Set(), names = new Set(), mails = new Set(), ids = new Set();
if (db) {
  const snap = await db.collection('prospects').select('phone', 'name', 'city', 'email', 'overtureId').get();
  snap.forEach(d => {
    const x = d.data(), k = phoneKey(x.phone);
    if (k) phones.add(k);
    if (x.email) mails.add(low(x.email));
    if (x.overtureId) ids.add(x.overtureId);
    names.add(low(x.name) + '|' + low(x.city));
  });
}

let con = null;
try {
  run.release = await latestRelease();
  con = await (await DuckDBInstance.create(':memory:')).connect();
  await con.run("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';");
} catch (e) { run.error = String(e.message || e).slice(0, 300); failed = true; }

for (const t of con ? targets : []) {
  const c = { city: t.city, country: t.country, found: 0, hot: 0, added: 0, skippedSaved: 0, error: '' };
  run.cities.push(c);
  try {
    const bk = low(t.city) + '|' + t.country;
    if (!boxes[bk]) { boxes[bk] = await cityBox(t.city, t.country); await new Promise(r => setTimeout(r, 1100)); }
    const box = boxes[bk];
    await con.run(`CREATE OR REPLACE TABLE p AS SELECT id, names.primary AS name, basic_category AS cat, phones, emails, socials, confidence,
        brand.names.primary AS brand, brand.wikidata AS wikidata, addresses[1].freeform AS street, addresses[1].postcode AS postcode,
        list_distinct(list_transform(sources, lambda x: x.dataset)) AS ds
      FROM read_parquet('s3://overturemaps-us-west-2/release/${run.release}/theme=places/type=place/*')
      WHERE bbox.xmin BETWEEN ${box.w} AND ${box.e} AND bbox.ymin BETWEEN ${box.s} AND ${box.n}
        AND coalesce(len(websites), 0) = 0 AND (operating_status IS NULL OR operating_status = 'open')`);
    // chains: a brand, or the same name 3+ times in the city
    await con.run(`DELETE FROM p WHERE brand IS NOT NULL OR wikidata IS NOT NULL
      OR lower(trim(name)) IN (SELECT lower(trim(name)) FROM p GROUP BY 1 HAVING count(*) >= 3)`);
    const rows = (await con.runAndReadAll(`SELECT * FROM p WHERE name IS NOT NULL AND cat IN (${s.types.map(sqlStr).join(',')})
      AND confidence >= ${Number(s.minConfidence) || 0} ORDER BY confidence DESC`)).getRowObjectsJson();
    c.found = rows.length;

    // keep the ones we can reach: India → a mobile number (WhatsApp); elsewhere → an email address
    const india = t.country === 'IN', hot = [];
    for (const r of rows) {
      const emails = (r.emails || []).filter(goodEmail);
      const phone = india ? (r.phones || []).map(x => indianMobile(x, t.city)).find(Boolean) || '' : String((r.phones || [])[0] || '');
      if (india ? !phone : !emails.length) continue;
      const social = (r.socials || [])[0] || '', conf = Number(r.confidence) || 0;
      hot.push({ id: r.id, name: String(r.name).trim(), cat: r.cat, phone, email: emails[0] || '', social, conf,
        street: String(r.street || '').replace(/\s+/g, ' ').trim(), postcode: r.postcode || '', ds: r.ds || [],
        score: Math.min(100, 45 + 20 + (social ? 10 : 0) + Math.round(conf * 25)) });
    }
    c.hot = hot.length;

    // take them type by type in turn, so one morning isn't all clothes shops; a different type leads each day
    const byType = new Map();
    for (const p of hot) { if (!byType.has(p.cat)) byType.set(p.cat, []); byType.get(p.cat).push(p); }
    const queues = [...byType.values()], offset = Math.floor(Date.now() / 86400000) % Math.max(1, queues.length);
    const fresh = [];
    while (fresh.length < t.perDay && queues.some(q => q.length)) {
      for (let i = 0; i < queues.length && fresh.length < t.perDay; i++) {
        const q = queues[(i + offset) % queues.length];
        while (q.length) {
          const p = q.shift(), k = phoneKey(p.phone), nk = low(p.name) + '|' + low(t.city), mk = low(p.email);
          if (ids.has(p.id) || (k && phones.has(k)) || (mk && mails.has(mk)) || names.has(nk)) { c.skippedSaved++; continue; }
          ids.add(p.id); if (k) phones.add(k); if (mk) mails.add(mk); names.add(nk);
          fresh.push(p); break;
        }
      }
    }

    if (db && fresh.length) {
      const batch = db.batch(), now = admin.firestore.FieldValue.serverTimestamp();
      for (const p of fresh) {
        const where = [p.street, p.postcode].filter(Boolean).join(' ').slice(0, 160);
        batch.set(db.collection('prospects').doc(), {
          name: p.name.slice(0, 120), phone: p.phone.slice(0, 30), email: p.email.slice(0, 200), link: p.social.slice(0, 300),
          note: `${pretty(p.cat)}${where ? ' · ' + where : ''}`.slice(0, 300), status: 'to-contact',
          website: '', maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' ' + t.city),
          score: p.score, source: 'auto-finder', category: pretty(p.cat), city: t.city, area: '', address: where,
          country: t.country, overtureId: p.id, sourceData: ['Overture Maps', ...p.ds.filter(d => d !== 'Overture')].join(', ').slice(0, 120),
          createdAt: now, updatedAt: now, by: 'auto-finder',
        });
      }
      await batch.commit();
    }
    c.added = DRY ? 0 : fresh.length;
    if (DRY) c.wouldAdd = fresh.length;
  } catch (e) {
    c.error = String(e.message || e).slice(0, 200);
    if (!e.soft) failed = true;
  }
  for (const k of ['found', 'hot', 'added', 'skippedSaved']) run[k] += c[k];
  console.log(`  ${t.country} city ${run.cities.length}: ${c.found} without a website in the chosen types, ${c.hot} reachable (${t.country === 'IN' ? 'mobile' : 'email'}), ` +
    `${c.skippedSaved} already saved, ${DRY ? c.wouldAdd + ' would be added' : c.added + ' added'}.` + (c.error ? ' Error: ' + c.error : ''));
}
if (!run.error) run.error = run.cities.filter(c => c.error).map(c => `${c.city}: ${c.error}`).join(' · ').slice(0, 300);
run.seconds = Math.round((Date.now() - started) / 1000);
console.log(`Morning finder (Overture ${run.release || '?'}): ${run.cities.length} place(s), ${run.added} added to the send queue in ${run.seconds}s.` + (failed ? ' Failed.' : ''));
if (ref) {
  const history = [run, ...(Array.isArray(saved.history) ? saved.history : [])].slice(0, 20);
  await ref.set({ ...(saved.on === undefined ? { on: s.on } : {}), boxes, lastRun: run, history }, { merge: true });
}
if (failed) process.exit(1);
