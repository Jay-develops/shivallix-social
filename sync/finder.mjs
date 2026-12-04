// Morning lead finder: finds local businesses with a mobile number and no website of their own, and adds them to
// the Shivallix send queue (Firestore `prospects`, status "to-contact", source "auto-finder").
// Runs every morning at 07:00 IST in GitHub Actions (.github/workflows/finder.yml). Settings: Firestore
// settings/autofinder, edited in the panel (tools.shivallix.in → Google Maps finder → "Every morning").
//
// Source: Google Places API (New) Text Search, with the key in settings/autofinder.placesKey (or the panel's
// settings/finder.placesKey). Capped at googleCap requests a morning (default 30, about 930 a month), inside
// Google's free monthly allowance for Text Search Enterprise (1,000 a month; more for India-priced accounts).
// OpenStreetMap is not used here: its public servers ask automated jobs not to use them.
//
// This repo is public, so the Actions log shows counts only: never names or phone numbers.
// Local dry run (no database; needs PLACES_KEY in the environment): node finder.mjs --dry
const DRY = process.argv.includes('--dry');
const admin = DRY ? null : (await import('firebase-admin')).default;

const DEFAULTS = {
  on: true,
  country: 'IN',
  city: 'Ahmedabad',
  areas: ['Satellite', 'Bopal', 'Prahlad Nagar', 'Vastrapur', 'Bodakdev', 'Thaltej', 'SG Highway', 'Navrangpura', 'Paldi',
    'Maninagar', 'Naranpura', 'Gota', 'Chandkheda', 'Shela', 'South Bopal', 'Science City', 'Nikol', 'Naroda', 'Vastral', 'Chandlodia'],
  types: ['Restaurant', 'Café', 'Bakery', 'Sweet shop', 'Salon', 'Spa', 'Gym', 'Dentist', 'Clinic', 'Physiotherapist', 'Coaching classes',
    'Preschool', 'Real estate agent', 'Interior designer', 'Chartered accountant', 'Boutique', 'Jewellery shop', 'Furniture shop',
    'Car service', 'Hotel', 'Banquet hall', 'Wedding photographer', 'Travel agency', 'Optician'],
  perDay: 25,        // most businesses added per morning
  googleCap: 30,     // most Google Text Search requests per morning (one type in one area = one request)
  minScore: 75,      // same "hot lead" line as the panel's auto-approve
  cursor: 0,         // where the next morning starts in the rotation
};

/* ── same scoring and maps as tools/assets/finder.js ── */
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|wa\.me|whatsapp\.com|linktr\.ee|linkin\.bio|justdial\.com|indiamart\.com|sulekha\.com|tradeindia\.com|business\.site|sites\.google\.com|youtube\.com|x\.com|twitter\.com|linkedin\.com|zomato\.com|swiggy\.com|magicpin\.in|practo\.com|g\.page|goo\.gl|maps\.app\.goo\.gl|bit\.ly|dotpe\.in|mydukaan\.io|wixsite\.com|blogspot\.com)$/i;
const webKind = url => { if (!url) return 'none'; try { return SOCIAL.test(new URL(url).hostname.replace(/^www\./, '')) ? 'social' : 'site'; } catch { return 'site'; } };
function score(p) {
  let s = p.web === 'none' ? 45 : p.web === 'social' ? 35 : 5;
  if (p.phone) s += 20;
  s += Math.min(25, Math.round(Math.log10((p.reviews || 0) + 1) * 12));
  if ((p.rating || 0) >= 4) s += 10;
  return Math.min(100, s);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DIAL = { IN: '91', AE: '971', GB: '44', US: '1' };

function intlPhone(raw, cc) {
  const d = String(raw || '').replace(/\D/g, ''); if (!d) return '';
  if (/^\s*(\+|00)/.test(raw)) return '+' + d.replace(/^00/, '');
  if (cc === 'IN') {
    if (d.length === 10 && /^[6-9]/.test(d)) return '+91 ' + d.slice(0, 5) + ' ' + d.slice(5);
    if (d.length === 11 && d[0] === '0') return '+91 ' + d.slice(1);
    if (d.length === 12 && d.startsWith('91')) return '+' + d;
    return '';
  }
  const dial = DIAL[cc] || '';
  if (dial && d.startsWith(dial) && d.length >= dial.length + 7) return '+' + d;
  return dial ? '+' + dial + ' ' + d.replace(/^0+/, '') : '';
}
// WhatsApp needs a mobile number: in India, landlines (STD codes) can't get the demo message.
const isMobile = (intl, cc) => { const d = String(intl).replace(/\D/g, ''); return cc !== 'IN' || (d.length === 12 && d.startsWith('91') && /[6-9]/.test(d[2])); };
const phoneKey = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
const low = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/* ── Google Places ── */
const FIELDS = 'places.id,places.displayName,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount,places.businessStatus,places.googleMapsUri,places.primaryTypeDisplayName,places.shortFormattedAddress';
async function runGoogle(s, key, combos) {
  const out = [];
  for (const [type, area] of combos) {
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      // Referer: the panel's key may be limited to tools.shivallix.in, so the job says it comes from there.
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS, Referer: 'https://tools.shivallix.in/' },
      body: JSON.stringify({ textQuery: `${type} in ${area}, ${s.city}`, pageSize: 20, languageCode: 'en', regionCode: s.country }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('google ' + r.status + ' ' + ((j.error && j.error.status) || ''));
    for (const p of j.places || []) {
      if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue;
      const item = { name: p.displayName ? p.displayName.text : '', category: type, phone: p.internationalPhoneNumber || intlPhone(p.nationalPhoneNumber, s.country),
        website: p.websiteUri || '', rating: p.rating || 0, reviews: p.userRatingCount || 0, area, source: 'google', maps: p.googleMapsUri || '' };
      item.web = webKind(item.website);
      item.score = score(item);
      out.push(item);
    }
    await sleep(400);
  }
  return out;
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
for (const k of ['areas', 'types']) if (!Array.isArray(s[k]) || !s[k].length) s[k] = DEFAULTS[k];
const reason = process.env.RUN_REASON || 'schedule';

if (!s.on && reason === 'schedule') { console.log('Morning finder is switched off in the panel. Nothing to do.'); process.exit(0); }

const started = Date.now();
const run = { at: new Date().toISOString(), source: 'google', reason, found: 0, hot: 0, added: 0, skippedSaved: 0, areas: [], error: '' };
try {
  const n = s.areas.length, total = n * s.types.length;
  const key = (db ? (saved.placesKey || ((await db.doc('settings/finder').get()).data() || {}).placesKey) : process.env.PLACES_KEY) || '';
  if (!key) throw Object.assign(new Error('Waiting for a Google Maps key: panel → Find leads → API key, tick "Share with all admins", Save.'), { soft: true });
  const combos = [];
  for (let i = 0; i < Math.min(s.googleCap, 60, total); i++) {
    const c = (s.cursor + i) % total;
    combos.push([s.types[c % s.types.length], s.areas[Math.floor(c / s.types.length) % n]]);
  }
  run.areas = [...new Set(combos.map(c => c[1]))];
  run.requests = combos.length;
  const list = await runGoogle(s, key, combos);
  s.cursor = (s.cursor + combos.length) % total;
  run.found = list.length;

  // keep hot leads with a WhatsApp-able number, best first
  const hot = list.filter(p => p.phone && isMobile(p.phone, s.country) && p.web !== 'site' && p.score >= s.minScore)
    .sort((a, b) => b.score - a.score || b.reviews - a.reviews);
  run.hot = hot.length;

  // skip anything already in prospects (same phone, or same name in the same city), and repeats within this run
  const phones = new Set(), names = new Set();
  if (db) {
    const snap = await db.collection('prospects').select('phone', 'name', 'city').get();
    snap.forEach(d => { const x = d.data(); const k = phoneKey(x.phone); if (k) phones.add(k); names.add(low(x.name) + '|' + low(x.city)); });
  }
  const fresh = [];
  for (const p of hot) {
    const k = phoneKey(p.phone), nk = low(p.name) + '|' + low(s.city);
    if ((k && phones.has(k)) || names.has(nk)) { run.skippedSaved++; continue; }
    phones.add(k); names.add(nk); fresh.push(p);
    if (fresh.length >= s.perDay) break;
  }

  if (db && fresh.length) {
    const batch = db.batch(), now = admin.firestore.FieldValue.serverTimestamp();
    for (const p of fresh) {
      batch.set(db.collection('prospects').doc(), {
        name: p.name.slice(0, 120), phone: p.phone, note: `${p.category} · ${p.area}`.slice(0, 300), status: 'to-contact',
        website: p.website, maps: p.maps, rating: p.rating, reviews: p.reviews, score: p.score, source: 'auto-finder',
        category: p.category, city: s.city, area: p.area, country: s.country, createdAt: now, updatedAt: now, by: 'auto-finder',
      });
    }
    await batch.commit();
  }
  run.added = DRY ? 0 : fresh.length;
  if (DRY) run.wouldAdd = fresh.length;
} catch (e) {
  run.error = String(e.message || e).slice(0, 300);
  run.waiting = !!e.soft; // no key yet: not a failure, so GitHub doesn't email a red X every morning
}
run.seconds = Math.round((Date.now() - started) / 1000);
console.log(`Morning finder: ${run.requests || 0} Google searches in ${run.areas.length} area(s), ${run.found} businesses seen, ${run.hot} hot with a mobile number and no website, ` +
  `${run.skippedSaved} already saved, ${DRY ? run.wouldAdd + ' would be added (dry run)' : run.added + ' added to the send queue'}.` + (run.error ? ' Error: ' + run.error : ''));
if (ref) {
  const history = [run, ...(Array.isArray(saved.history) ? saved.history : [])].slice(0, 20);
  await ref.set({ ...(saved.on === undefined ? { on: s.on } : {}), cursor: s.cursor, lastRun: run, history }, { merge: true });
}
if (run.error && !run.waiting) process.exit(1);
