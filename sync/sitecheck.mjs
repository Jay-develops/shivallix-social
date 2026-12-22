// Is a business's website broken? Opens the homepage once, like a visitor would (no crawling).
// Returns null when the site works, or { kind, issue } where `issue` reads well inside
// "it isn't working (…)" in the outreach message.
// The message tells an owner their website is broken, so every rule here must be sure. When in doubt (a timeout,
// a dropped connection, a firewall page, a long page that merely mentions a parking company) the answer is "fine".
const UA = 'Mozilla/5.0 (compatible; ShivallixSiteCheck/1.0; +https://shivallix.in)';
// \b in front of the company names: "sheridan.com" and "tuxedo.com" used to match dan.com and sedo.com.
const PARKED = /(domain|this site) (is|may be) for sale|buy this domain|domain for sale|\b(?:www\.)?(?:hugedomains|sedo|dan|afternic|bodis)\.com\b|\bparkingcrew\b|this domain has expired|domain has expired|renew (this|your) domain/i;
const SUSPENDED = /account (has been )?suspended|website (is )?suspended|this account has been suspended|site (is )?(temporarily )?(unavailable|disabled) due to/i;
const BUILDING = /under construction|coming soon|site is being built|website is on the way|launching soon/i;
// Server default pages are short and say it up front: "See how it works!" on a real page is not Apache's "It works!".
const DEFAULT_HOST = /^\s*index of \/|apache2 (ubuntu|debian) default page|welcome to nginx!|default web site page|^\s*it works!|hostinger.{0,80}(default|placeholder)|cpanel.{0,80}default/i;
// A firewall or "checking your browser" page answers robots with 403/503: the site works for people.
const BOT_WALL = /just a moment|checking your browser|attention required|verify you are (a )?human|captcha|cloudflare|access denied|request blocked|sucuri|incapsula|akamai/i;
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

/** A parked, suspended, default or "coming soon" page instead of a real website? Judged on the text people see, never on the code. */
export function notASite(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 20000);
  return (text.length < 6000 && (PARKED.test(text) || SUSPENDED.test(text))) || (text.length < 3000 && DEFAULT_HOST.test(text)) || (text.length < 1500 && BUILDING.test(text));
}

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

// down: the server itself refuses or can't be reached. A timeout or a dropped connection is "unsure": many hosts
// drop visitors from data-centre addresses (where this job runs) while the site works fine for everyone else.
const kindOfError = code =>
  /ENOTFOUND|ENODATA/i.test(code) ? 'dns'
    : /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME/i.test(code) ? 'tls'
      : /ECONNREFUSED|EHOSTUNREACH|ENETUNREACH/i.test(code) ? 'down'
        : 'unsure';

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
  if (r.error) { const k = kindOfError(r.error); return k === 'unsure' ? null : { kind: k, issue: ISSUE[k] }; }
  if (PARK_HOSTS.test(new URL(r.url).hostname)) return { kind: 'parked', issue: ISSUE.parked };
  if (r.status >= 500 && BOT_WALL.test(r.body.slice(0, 20000))) return null;
  if (r.status >= 500) return { kind: 'server', issue: ISSUE.server };
  if (r.status === 404 || r.status === 410) return { kind: 'notfound', issue: ISSUE.notfound };
  if (r.status >= 400) return null;              // 401/403/429: a firewall or bot block, not proof it's broken
  const text = r.body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 20000);
  // Parked, suspended and default pages are short. A full page that only mentions one of these phrases is a working site.
  if (text.length < 6000 && PARKED.test(text)) return { kind: 'parked', issue: ISSUE.parked };
  if (text.length < 6000 && SUSPENDED.test(text)) return { kind: 'suspended', issue: ISSUE.suspended };
  if (text.length < 3000 && DEFAULT_HOST.test(text)) return { kind: 'blank', issue: ISSUE.blank };
  if (text.length < 1500 && BUILDING.test(text)) return { kind: 'building', issue: ISSUE.building };
  return null;
}

/* ── Old websites (lead kind "old"): the site works, but it is clearly dated. ──
   Same care as above: only signs that are plain in the page itself, never a guess about the design.
   Strong (one is enough): no phone layout (no viewport tag), Flash, a frameset.
   Weak (both needed): no https ("Not secure" in browsers), a copyright year 6+ years old.
   `issue` reads well after "I looked at your website and noticed …". */
export const OLD_ISSUE = {
  frames: 'it uses an old frames layout that phones cannot show properly',
  flash: 'parts of it use Flash, which browsers no longer show',
  nomobile: 'it is not built for phone screens',
  http: 'browsers mark it “Not secure”',
  dated: y => `the footer still says © ${y}`,
};
/** Pure check of one fetched homepage: { status, url, body } plus whether https failed. null = not clearly old. */
export function oldSignals(r, { httpOnly = false, year = new Date().getFullYear() } = {}) {
  if (!r || r.error || r.status >= 300 || !r.body) return null;
  const head = r.body.slice(0, 60000);
  const text = r.body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 20000);
  if (text.length < 800 || BOT_WALL.test(text.slice(0, 3000))) return null;               // not a real page, or a firewall page
  if ((text.length < 6000 && (PARKED.test(text) || SUSPENDED.test(text))) || (text.length < 3000 && DEFAULT_HOST.test(text))) return null;
  const found = [];
  if (/<frameset[\s>]/i.test(head)) found.push(['frames', OLD_ISSUE.frames]);
  if (/\.swf\b|application\/x-shockwave-flash/i.test(head)) found.push(['flash', OLD_ISSUE.flash]);
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(head)) found.push(['nomobile', OLD_ISSUE.nomobile]);
  const strong = found.length > 0;
  if (httpOnly) found.push(['http', OLD_ISSUE.http]);
  const years = [...text.matchAll(/(?:©|\(c\)|copyright)\s*(?:(?:19|20)\d{2}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map(m => +m[1]).filter(y => y <= year);
  const newest = years.length ? Math.max(...years) : 0;
  if (newest && newest <= year - 6) found.push(['dated', OLD_ISSUE.dated(newest)]);
  const weak = found.filter(f => f[0] === 'http' || f[0] === 'dated').length;
  if (!strong && weak < 2) return null;
  const top = found.slice(0, 2);
  return { kind: top.map(f => f[0]).join('+'), issue: top.map(f => f[1]).join(', and ') };
}
/** null = works and looks current (or unsure), or { kind, issue } for a working but clearly old site. Broken sites are null here. */
export async function checkOld(raw) {
  let url = String(raw || '').trim();
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let r = await open(url), httpOnly = false;
  if (r.error && /^https:/i.test(url)) {
    if (kindOfError(r.error) !== 'unsure' && kindOfError(r.error) !== 'down') return null;   // dns/tls: the broken check's job
    r = await open(url.replace(/^https:/i, 'http:'));
    if (r.error) return null;
    httpOnly = true;
  } else if (!r.error && /^http:/i.test(r.url || '')) {
    const s = await open(r.url.replace(/^http:/i, 'https:'), 8000);
    httpOnly = !!s.error;
  }
  if (r.error || PARK_HOSTS.test(new URL(r.url || url).hostname)) return null;
  return oldSignals(r, { httpOnly });
}

/** Check many sites, a few at a time. Sites that fail to load are checked again a minute later.
    check = checkSite (broken websites, the default) or checkOld (old websites). */
export async function checkSites(items, { concurrency = 12, recheckAfterMs = 60000, check = checkSite } = {}) {
  const out = new Map();
  const runAll = async list => {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, async () => {
      while (i < list.length) { const it = list[i++]; out.set(it.id, await check(it.url)); }
    }));
  };
  await runAll(items);
  if (check !== checkSite) return out;
  const again = items.filter(it => { const r = out.get(it.id); return r && (r.kind === 'down' || r.kind === 'server'); });
  if (again.length) { await new Promise(r => setTimeout(r, recheckAfterMs)); await runAll(again); }
  return out;
}
