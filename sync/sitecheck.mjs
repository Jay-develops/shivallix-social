// Is a business's website broken? Opens the homepage once, like a visitor would (no crawling).
// Returns null when the site works, or { kind, issue } where `issue` reads well inside
// "it isn't working (…)" in the outreach message.
const UA = 'Mozilla/5.0 (compatible; ShivallixSiteCheck/1.0; +https://shivallix.in)';
const PARKED = /(domain|this site) (is|may be) for sale|buy this domain|domain for sale|hugedomains\.com|sedo\.com|dan\.com|afternic|parkingcrew|bodis\.com|this domain has expired|domain has expired|renew (this|your) domain/i;
const SUSPENDED = /account (has been )?suspended|website (is )?suspended|this account has been suspended|site (is )?(temporarily )?(unavailable|disabled) due to/i;
const BUILDING = /under construction|coming soon|site is being built|website is on the way|launching soon/i;
const DEFAULT_HOST = /index of \/|apache2 (ubuntu|debian) default page|welcome to nginx!|default web site page|it works!|hostinger.*(default|placeholder)|cpanel.*default/i;
const PARK_HOSTS = /(^|\.)(sedoparking\.com|parkingcrew\.net|bodis\.com|hugedomains\.com|dan\.com|afternic\.com|ww\d+\.)/i;

export const ISSUE = {
  dns: 'the web address no longer opens',
  down: 'the page does not load',
  server: 'it shows a server error',
  notfound: 'it shows “page not found”',
  tls: 'browsers show a security warning',
  parked: 'the address shows a “domain for sale” page',
  suspended: 'it shows “account suspended”',
  building: 'it still says “under construction”',
  blank: 'it shows a blank default page',
};

async function open(url, ms = 12000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'en' } });
    let body = '';
    if (/html|text/i.test(r.headers.get('content-type') || '')) {
      const reader = r.body.getReader(); let n = 0; const dec = new TextDecoder();
      while (n < 200000) { const { done, value } = await reader.read(); if (done) break; n += value.length; body += dec.decode(value, { stream: true }); }
      try { await reader.cancel(); } catch { /* closed */ }
    } else { try { await r.body?.cancel(); } catch { /* closed */ } }
    return { status: r.status, url: r.url, body };
  } catch (e) {
    const code = (e.cause && (e.cause.code || e.cause.name)) || e.name || e.message;
    return { error: String(code) };
  } finally { clearTimeout(t); }
}

const kindOfError = code =>
  /ENOTFOUND|EAI_AGAIN|ENODATA/i.test(code) ? 'dns'
    : /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME/i.test(code) ? 'tls'
      : 'down';

/** null = fine, or { kind, issue }. `url` as listed by the business. */
export async function checkSite(raw) {
  let url = String(raw || '').trim();
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let r = await open(url);
  // listed as https but only http works, or the https certificate is broken: try plain http once
  if (r.error && /^https:/i.test(url)) {
    const k = kindOfError(r.error);
    if (k === 'dns') return { kind: 'dns', issue: ISSUE.dns };
    const h = await open(url.replace(/^https:/i, 'http:'));
    if (!h.error && h.status < 400 && k === 'tls') return { kind: 'tls', issue: ISSUE.tls };
    if (!h.error) r = h;
  }
  if (r.error) { const k = kindOfError(r.error); return { kind: k, issue: ISSUE[k] }; }
  if (PARK_HOSTS.test(new URL(r.url).hostname)) return { kind: 'parked', issue: ISSUE.parked };
  if (r.status >= 500) return { kind: 'server', issue: ISSUE.server };
  if (r.status === 404 || r.status === 410) return { kind: 'notfound', issue: ISSUE.notfound };
  if (r.status >= 400) return null;              // 401/403/429: a firewall or bot block, not proof it's broken
  const text = r.body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 20000);
  if (PARKED.test(text)) return { kind: 'parked', issue: ISSUE.parked };
  if (SUSPENDED.test(text)) return { kind: 'suspended', issue: ISSUE.suspended };
  if (DEFAULT_HOST.test(text)) return { kind: 'blank', issue: ISSUE.blank };
  if (text.length < 1500 && BUILDING.test(text)) return { kind: 'building', issue: ISSUE.building };
  return null;
}

/** Check many sites, a few at a time. Sites that fail to load are checked again a minute later. */
export async function checkSites(items, { concurrency = 12, recheckAfterMs = 60000 } = {}) {
  const out = new Map();
  const runAll = async list => {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, async () => {
      while (i < list.length) { const it = list[i++]; out.set(it.id, await checkSite(it.url)); }
    }));
  };
  await runAll(items);
  const again = items.filter(it => { const r = out.get(it.id); return r && (r.kind === 'down' || r.kind === 'server'); });
  if (again.length) { await new Promise(r => setTimeout(r, recheckAfterMs)); await runAll(again); }
  return out;
}
