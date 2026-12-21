// Applies sync/targets-plan.json to the morning finder's targets (Firestore settings/autofinder.targets), once.
// Started by .github/workflows/targets-plan.yml when that file changes on main, so a change of daily counts is a pull
// request that Jay merges. Each plan has an `id`: once applied it is stamped on the settings (planApplied) and never
// applied again, so later edits in the panel (tools.shivallix.in → Find leads → Every morning) are kept.
//   set: every target that matches gets this perDay (several matches share it).
//   add: a new target in the city of the first target that matches `like`, unless one with that kind is already there.
// Public repo: the log shows countries, kinds and counts only, never cities or businesses.
// Local check without writing: DRY=1 node targets-plan.mjs (needs FIREBASE_SERVICE_ACCOUNT).
import fs from 'node:fs';

const DRY = !!process.env.DRY;
const plan = JSON.parse(fs.readFileSync(new URL('./targets-plan.json', import.meta.url), 'utf8'));
const admin = (await import('firebase-admin')).default;
if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT secret in the GitHub repo.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const ref = admin.firestore().doc('settings/autofinder');
const s = (await ref.get()).data() || {};
if (s.planApplied === plan.id) { console.log(`Plan ${plan.id} was already applied. Nothing to do.`); process.exit(0); }
if (!Array.isArray(s.targets) || !s.targets.length) { console.error('No targets saved in the panel yet: nothing to change.'); process.exit(1); }

const targets = s.targets.map(t => ({ ...t }));
const matches = (t, m) => Object.entries(m).every(([k, v]) => (k === 'indian' ? !!t.indian === v : String(t[k] || (k === 'niche' ? 'all' : '')) === v));
const sumOf = c => targets.filter(t => t.country === c).reduce((n, t) => n + (Number(t.perDay) || 0), 0);
const before = { US: sumOf('US'), IN: sumOf('IN') };

for (const r of plan.set) {
  const hit = targets.filter(t => matches(t, r.match));
  hit.forEach((t, i) => { t.perDay = Math.min(50, Math.max(1, Math.floor(r.perDay / hit.length) + (i < r.perDay % hit.length ? 1 : 0))); });
  console.log(`set ${r.match.country} ${r.match.kind}: ${hit.length} target(s) → ${r.perDay} a day in all`);
}
for (const r of plan.add) {
  const like = targets.find(t => matches(t, r.like));
  if (!like) { console.log(`add ${r.like.country} ${r.kind}: no matching target to copy the city from, skipped`); continue; }
  if (targets.some(t => t.country === like.country && t.city === like.city && t.kind === r.kind)) { console.log(`add ${like.country} ${r.kind}: already there, skipped`); continue; }
  const id = `${like.city}-${like.country}-all-${r.kind}-plan`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);
  targets.push({ id, city: like.city, country: like.country, niche: 'all', kind: r.kind, perDay: Math.min(50, r.perDay), indian: false });
  console.log(`add ${like.country} ${r.kind}: ${r.perDay} a day`);
}
console.log(`Daily total: US ${before.US} → ${sumOf('US')}, India ${before.IN} → ${sumOf('IN')}.${DRY ? ' Dry run: nothing saved.' : ''}`);
if (!DRY) await ref.set({ targets, planApplied: plan.id, planAppliedAt: new Date().toISOString() }, { merge: true });
