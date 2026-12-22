// Tests for the old-website check (sitecheck.mjs): node sitecheck.test.mjs, and LIVE=1 for two public pages.
import { oldSignals } from './sitecheck.mjs';
const filler = 'Welcome to our family dental practice. We offer cleanings, fillings and crowns. '.repeat(15);
const page = (head, foot) => `<html><head>${head}<title>X</title></head><body><p>${filler}</p><footer>${foot}</footer></body></html>`;
const vp = '<meta name="viewport" content="width=device-width">';
const cases = [
  ['modern', page(vp, '© 2025 Smile Dental'), {}, null],
  ['no viewport', page('', '© 2025'), {}, 'nomobile'],
  ['old year only', page(vp, 'Copyright © 2016 Smile'), {}, null],
  ['old year + http', page(vp, '&copy; 2012-2016 Smile'.replace('&copy;','©')), { httpOnly: true }, 'http+dated'],
  ['http only', page(vp, '© 2024'), { httpOnly: true }, null],
  ['frames', '<html><head></head><frameset><frame src="a.html"></frameset><body>' + filler + '</body></html>', {}, 'frames+nomobile'],
  ['short page', '<html><body>Hi</body></html>', {}, null],
  ['firewall', page('', 'Just a moment... checking your browser ' + filler), {}, null],
  ['redirect status', { status: 301 }, {}, null],
];
let bad = 0;
for (const [name, body, opt, want] of cases) {
  const r = typeof body === 'string' ? { status: 200, url: 'https://a.com/', body } : body;
  const got = oldSignals(r, { year: 2026, ...opt });
  const ok = (got ? got.kind : null) === want;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', name, '->', got && got.kind, got && got.issue);
}
// Own-website search (research-rules.mjs): a real site must count as theirs even when its code or menu mentions GoDaddy, dan.com or "coming soon".
{
  const { findOwnSite } = await import(process.env.RULES_FILE || './research-rules.mjs');
  const lead = { name: 'Sheridan Dental Care', city: 'Austin', address: '12 Main St 78701', country: 'US' }, real = globalThis.fetch;
  const site = extra => '<html><head><script src="https://img1.wsimg.com/godaddy.js"></script></head><body><h1>Sheridan Dental Care, Austin 78701</h1><p>' + filler.repeat(6) + '</p>' + extra + '</body></html>';
  for (const [name, html, want] of [
    ['real site made with GoDaddy', site(''), true],
    ['real site with a "coming soon" line', site('<p>New clinic coming soon</p>'), true],
    ['real site that links sheridan.com', site('<a href="https://www.sheridan.com/">more</a>'), true],
    ['parked page', '<html><head>' + '<meta name="x" content="y">'.repeat(80) + '</head><body>Sheridan Dental Care Austin: this domain is for sale</body></html>', false],
    ['under construction', '<html><head>' + '<meta name="x" content="y">'.repeat(80) + '</head><body>Sheridan Dental Care Austin, under construction</body></html>', false],
  ]) {
    globalThis.fetch = async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
    const got = !!(await findOwnSite(lead)).url;
    if (got !== want) bad++;
    console.log(got === want ? 'ok  ' : 'FAIL', 'own site:', name, '->', got);
  }
  globalThis.fetch = real;
}
// LIVE=1: open two well-known public pages (never a lead's site): an essay page with no phone layout that must read as old, and our own site that must not.
if (process.env.LIVE) {
  const { checkOld, checkSite } = await import('./sitecheck.mjs');
  for (const [url, wantOld] of [['https://paulgraham.com/greatwork.html', true], ['https://shivallix.in/', false]]) {
    const r = await checkOld(url), b = await checkSite(url);
    const ok = !!r === wantOld && !b;
    if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', 'live', url, '->', r ? r.kind + ': ' + r.issue : 'not old', '| broken:', b ? b.kind : 'no');
  }
}
process.exit(bad ? 1 : 0);
