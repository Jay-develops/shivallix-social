// Small shared helpers for the sync job.

export const DAY = 86400000;

/** 'YYYY-MM-DD' for the UTC day `n` days before today. */
export function ymd(daysAgo = 0) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo))
    .toISOString().slice(0, 10);
}

/** Unix seconds for the start (00:00 UTC) of the day `n` days ago. */
export function unixDay(daysAgo = 0) {
  return Math.floor(Date.parse(`${ymd(daysAgo)}T00:00:00Z`) / 1000);
}

/** Coerce an insights value (number, or object of numbers for breakdowns) to a number. */
export function num(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  if (v && typeof v === 'object') {
    return Object.values(v).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0);
  }
  return null;
}

/** Merge per-day values into a { date -> row } map. */
export function mergeDaily(map, date, key, value) {
  if (value == null || Number.isNaN(value)) return;
  const row = map.get(date) || { date };
  row[key] = (row[key] ?? 0) + value;
  map.set(date, row);
}

/**
 * Turn daily rows + explicitly-fetched totals into { '7': {...}, '30': {...}, '90': {...} }.
 * Explicit totals win; otherwise a metric is the sum of its daily values in the window
 * (only if at least one day in the window has it).
 */
export function buildPeriods(dailyRows, explicit = {}) {
  const out = {};
  for (const range of [7, 30, 90]) {
    const from = ymd(range);
    const to = ymd(1);
    const rows = dailyRows.filter((r) => r.date >= from && r.date <= to);
    const p = {};
    for (const key of ['views', 'engagement', 'newFollowers', 'watchMinutes']) {
      const vals = rows.map((r) => r[key]).filter((v) => typeof v === 'number');
      if (vals.length) p[key] = vals.reduce((a, b) => a + b, 0);
    }
    Object.assign(p, Object.fromEntries(
      Object.entries(explicit[range] || {}).filter(([, v]) => typeof v === 'number'),
    ));
    out[String(range)] = p;
  }
  return out;
}

export function short(err) {
  const m = String(err?.message || err);
  return m.length > 220 ? `${m.slice(0, 217)}…` : m;
}

/** fetch → JSON, throwing a readable error for non-2xx or API error payloads. */
export async function getJson(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!res.ok || body.error) {
    const e = body.error;
    const msg = (typeof e === 'object' ? (e.message || e.error_user_msg || e.status) : e)
      || body.error_description || body.raw || res.statusText;
    const err = new Error(`${res.status} ${msg}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}
