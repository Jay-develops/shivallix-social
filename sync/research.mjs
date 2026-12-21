// Morning lead research: the step between the finder and the send buttons, with no AI, no laptop and no person.
// Runs in GitHub Actions right after the morning finder (.github/workflows/research.yml).
// The send buttons only take a lead that has `what`, a 5-6 line `brief` and an exact demo `design` (hasBrief in
// tools/assets/demolink.js). This job gives them to every new lead it is sure about:
//   1. An own website the map doesn't list? It tries the web addresses the name and email point to
//      (myvisioneyecare.com…). One that opens with the business's name on it → "has a website", out of the queue.
//   2. The design: the demo page's own word rules on the NAME and the map CATEGORY (research-rules.mjs). Ready only
//      when they agree or one says nothing; a clash is left alone (autoResearch.result = "unsure").
//   3. Saves what / brief / design and the public demolinks record, exactly like tools/assets/research.js save().
// Each lead is looked at once (autoResearch is stamped). A report with names goes to the private Firestore doc
// settings/autoresearch; this repo is public, so the log shows counts only.
// Local test without writing: DRY=1 node research.mjs (needs FIREBASE_SERVICE_ACCOUNT).
import { loadLib, decide, briefOf, findOwnSite } from './research-rules.mjs';

const DRY = !!process.env.DRY;
const LIMIT = Math.max(1, Math.min(600, Number(process.env.RESEARCH_LIMIT) || 300));
const admin = (await import('firebase-admin')).default;
if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret in the GitHub repo.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore(), now = () => admin.firestore.FieldValue.serverTimestamp();

/* ── the public demo record, same as demoInfo() in tools/assets/demolink.js ── */
const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'your-business';
function short4(seed) {
  let h = 2166136261;
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).padStart(4, '0').slice(-4);
}
const NOTE_WORDS = /\b(website|site|instagram|facebook|youtube|page|domain|online|updated|loaded|mobile|https?|followers?|reviews?|rating|opp|near|behind|road|rd|society|apartment|appartment|complex|floor|shop no|no website|wix|justdial|decent|old|slow|broken|working)\b/i;
const looksLikeCat = s => !!s && s.length <= 40 && !/[\d/:;()"@]/.test(s) && !NOTE_WORDS.test(s);
const looksLikePlace = s => !!s && s.length <= 40 && (s.match(/,/g) || []).length <= 1 && !/[\d/:;()"@]/.test(s) && !NOTE_WORDS.test(s);
function marketIntl(p) {
  const c = String(p.country || '').toUpperCase();
  if (c) return c !== 'IN';
  const raw = String(p.phone || '').trim(), d = raw.replace(/\D/g, '');
  if (!d || (d.length === 12 && d.startsWith('91')) || (d.length === 11 && d[0] === '0') || (d.length === 10 && /^[6-9]/.test(d))) return false;
  return /^(\+|00)/.test(raw) || (d.length === 11 && d[0] === '1') || (d.length === 10 && /^[2-5]/.test(d));
}
function demoInfo(p) {
  const name = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Your Business';
  const [n1, n2] = String(p.note || '').split('·').map(s => s.trim());
  const cat = [p.what, p.category, n1].find(looksLikeCat) || '';
  const area = [p.area && p.city && p.area !== p.city ? p.area + ', ' + p.city : '', p.area, p.city, n2].find(looksLikePlace) || '';
  const us = p.source === 'usa-list' || marketIntl(p);
  const code = slugify(name) + '-' + short4(p.id ? 'p:' + p.id : 'n:' + name.toLowerCase() + '|' + (p.phone || '').replace(/\D/g, ''));
  return { code, data: { name, cat: cat.slice(0, 40), area: area.slice(0, 40), country: us ? 'US' : 'IN', ...(p.design ? { design: p.design } : {}), pid: String(p.id).slice(0, 80) } };
}

/* ── run ── */
const started = Date.now();
const run = { at: new Date().toISOString(), dry: DRY, looked: 0, ready: 0, hasSite: 0, unsure: 0, errors: 0, error: '', items: [] };
let failed = false;
try {
  const lib = await loadLib();
  // Only the newest waiting leads (the same query the admin panel uses), never the whole collection: free database plan.
  const snap = await db.collection('prospects').where('status', '==', 'to-contact').orderBy('createdAt', 'desc').limit(LIMIT).get();
  const todo = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !p.offer && !p.design && !p.briefAt && !p.autoResearch && p.name);
  run.looked = todo.length;

  async function one(p) {
    const item = { id: p.id, name: String(p.name).slice(0, 80), way: /instagram\.com/i.test(p.link || '') ? 'ig' : p.email ? 'em' : 'wa' };
    try {
      const ref = db.collection('prospects').doc(p.id), stamp = { at: run.at, by: 'morning research (rules)' };
      // A listed website that's broken or old is the finder's own lead: no need to look for another site
      // (an old site would otherwise be found here and the lead taken out as "has a website").
      const site = p.siteIssue || p.siteOld ? { tries: 0 } : await findOwnSite(p);
      if (site.url) {
        item.result = 'has a website'; item.website = site.url; run.hasSite++;
        const brief = [`${p.name} has its own website at ${site.url}, which the map listing does not show.`,
          `The page opened and has the business's name on it, checked by the morning job.`,
          `Map category: ${p.category || 'none'}. City: ${p.city || 'not listed'}.`, 'No demo: they already have a site.'].join('\n');
        if (!DRY) await ref.update({ what: 'Has its own website', brief, briefAt: now(), design: 'none', status: 'not-a-fit', noDemoWhy: 'has a website',
          website: site.url, autoResearch: { ...stamp, result: 'has a website' }, updatedAt: now() });
        return item;
      }
      const d = decide(p, lib);
      if (d.unsure) {
        item.result = 'unsure'; item.why = d.unsure; run.unsure++;
        if (!DRY) await ref.update({ autoResearch: { ...stamp, result: 'unsure', why: d.unsure.slice(0, 160) } });
        return item;
      }
      const brief = briefOf(p, d, site.tries);
      item.result = 'ready'; item.design = d.design; item.what = d.what; run.ready++;
      if (!DRY) {
        const { code, data } = demoInfo({ ...p, what: d.what, design: d.design });
        item.code = code;
        await db.collection('demolinks').doc(code).set({ ...data, updatedAt: now() });
        await ref.update({ what: d.what, brief, briefAt: now(), design: d.design, autoResearch: { ...stamp, result: 'ready' }, updatedAt: now() });
      }
      return item;
    } catch (e) { run.errors++; item.result = 'error'; item.why = String(e.message || e).slice(0, 160); return item; }
  }
  // A few at a time: each lead tries a handful of web addresses.
  for (let i = 0; i < todo.length; i += 12) run.items.push(...await Promise.all(todo.slice(i, i + 12).map(one)));
} catch (e) { run.error = String(e.message || e).slice(0, 300); failed = true; }

run.seconds = Math.round((Date.now() - started) / 1000);
const ways = w => run.items.filter(x => x.result === 'ready' && x.way === w).length;
console.log(`Morning research${DRY ? ' (dry run, nothing saved)' : ''}: ${run.looked} new lead(s) looked at, ${run.ready} ready for a demo ` +
  `(WhatsApp ${ways('wa')}, email ${ways('em')}, Instagram ${ways('ig')}), ${run.hasSite} already have a website, ${run.unsure} left for a person, ` +
  `${run.errors} error(s) in ${run.seconds}s.` + (run.error ? ' Failed: ' + run.error : ''));
try {
  const ref = db.doc('settings/autoresearch'), old = (await ref.get()).data() || {};
  const summary = ({ items, ...rest }) => rest;
  await ref.set({ lastRun: { ...run, items: run.items.slice(0, 400) }, history: [summary(run), ...(old.history || [])].slice(0, 30) });
} catch (e) { console.error('Could not save the run report.'); failed = true; }
if (failed || run.errors) process.exit(1);
