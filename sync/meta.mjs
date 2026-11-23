// Facebook Pages + Instagram (professional accounts linked to a Page) via the Graph API.
//
// Meta renames and retires insight metrics from time to time, so every metric here
// is looked up from a list of candidates and failures are recorded as warnings
// instead of failing the whole account.

import { getJson, num, unixDay, mergeDaily, buildPeriods, short, DAY } from './util.mjs';

const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;

function graph(path, params = {}, token) {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
  if (token) u.searchParams.set('access_token', token);
  return getJson(u);
}

async function paginate(path, params, token, max = 500) {
  const out = [];
  let page = await graph(path, params, token);
  for (;;) {
    out.push(...(page.data || []));
    const next = page.paging?.next;
    if (!next || out.length >= max) break;
    page = await getJson(next);
  }
  return out;
}

/** Graph `end_time` for a period=day value is the end of that day → step back one day. */
const dayOf = (endTime) => new Date(Date.parse(endTime) - DAY).toISOString().slice(0, 10);

/* ---------------- connect ---------------- */

/**
 * Exchange the OAuth `code` from Facebook Login for Business for long-lived Page tokens
 * and return every Page (and its linked Instagram account) the person granted.
 */
export async function connectMeta(code, redirectUri) {
  const appId = need('META_APP_ID');
  const secret = need('META_APP_SECRET');
  const shortTok = await graph('/oauth/access_token', {
    client_id: appId, client_secret: secret, redirect_uri: redirectUri, code,
  });
  const longTok = await graph('/oauth/access_token', {
    grant_type: 'fb_exchange_token', client_id: appId, client_secret: secret,
    fb_exchange_token: shortTok.access_token,
  });
  // Page tokens derived from a long-lived user token do not expire.
  const pages = await paginate('/me/accounts', {
    fields: 'id,name,access_token,link,picture.type(large){url},'
      + 'instagram_business_account{id,username,name,profile_picture_url}',
    limit: 100,
  }, longTok.access_token);

  const accounts = [];
  for (const p of pages) {
    accounts.push({
      id: `fb_${p.id}`,
      platform: 'facebook',
      externalId: p.id,
      name: p.name,
      handle: '',
      avatar: p.picture?.data?.url || '',
      url: p.link || `https://facebook.com/${p.id}`,
      secret: { pageToken: p.access_token },
    });
    const ig = p.instagram_business_account;
    if (ig?.id) {
      accounts.push({
        id: `ig_${ig.id}`,
        platform: 'instagram',
        externalId: ig.id,
        name: ig.name || ig.username,
        handle: ig.username ? `@${ig.username}` : '',
        avatar: ig.profile_picture_url || '',
        url: ig.username ? `https://instagram.com/${ig.username}` : '',
        pageId: p.id,
        secret: { pageToken: p.access_token },
      });
    }
  }
  return accounts;
}

/* ---------------- Facebook Page ---------------- */

const FB_METRICS = {
  views: ['page_media_view', 'page_impressions'],
  engagement: ['page_post_engagements'],
  newFollowers: ['page_daily_follows_unique', 'page_daily_follows', 'page_fan_adds_unique'],
};

/** Fetch a daily series in ≤30-day chunks, trying candidate metric names until one works. */
async function pageSeries(objectId, token, candidates, warnings, label) {
  const chunks = [[30, 0], [60, 30], [90, 60]];
  let chosen = null;
  let lastErr = null;
  const values = [];
  for (const [from, to] of chunks) {
    const tryList = chosen ? [chosen] : candidates;
    for (const metric of tryList) {
      try {
        const r = await graph(`/${objectId}/insights`, {
          metric, period: 'day', since: unixDay(from), until: unixDay(to),
        }, token);
        const series = r.data?.find((d) => d.name === metric) || r.data?.[0];
        for (const v of series?.values || []) values.push({ date: dayOf(v.end_time), value: num(v.value) });
        chosen = metric;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!chosen) break; // nothing worked on the most recent chunk; don't keep trying older ones
  }
  if (!chosen && lastErr) warnings.push(`${label}: ${short(lastErr)}`);
  return values;
}

export async function syncFacebook(acct, secret) {
  const token = secret.pageToken;
  const warnings = [];
  const info = await graph(`/${acct.externalId}`, {
    fields: 'name,followers_count,fan_count,link,picture.type(large){url}',
  }, token);

  const daily = new Map();
  for (const [key, candidates] of Object.entries(FB_METRICS)) {
    for (const { date, value } of await pageSeries(acct.externalId, token, candidates, warnings, `Facebook ${key}`)) {
      mergeDaily(daily, date, key, value);
    }
  }

  let topPosts = [];
  try {
    const posts = await graph(`/${acct.externalId}/posts`, {
      fields: 'id,message,created_time,permalink_url,full_picture,shares,'
        + 'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)',
      limit: 30,
    }, token);
    topPosts = (posts.data || []).map((p) => ({
      id: p.id,
      title: (p.message || '').slice(0, 140),
      url: p.permalink_url,
      thumb: p.full_picture || '',
      date: p.created_time,
      likes: p.reactions?.summary?.total_count ?? 0,
      comments: p.comments?.summary?.total_count ?? 0,
      shares: p.shares?.count ?? 0,
    }));
  } catch (e) {
    warnings.push(`Facebook posts: ${short(e)}`);
  }

  const dailyRows = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    profile: {
      name: info.name,
      avatar: info.picture?.data?.url,
      url: info.link,
    },
    totals: { followers: info.followers_count ?? info.fan_count ?? null },
    daily: dailyRows,
    periods: buildPeriods(dailyRows),
    topPosts,
    warnings,
  };
}

/* ---------------- Instagram ---------------- */

const IG_TOTAL_METRICS = ['views', 'total_interactions', 'likes', 'comments', 'shares', 'saves'];

/** total_value insights for one window (≤30 days). Tries all metrics at once, then one by one. */
async function igTotals(igId, token, from, to, warnings) {
  const params = { period: 'day', metric_type: 'total_value', since: unixDay(from), until: unixDay(to) };
  const read = (r) => Object.fromEntries((r.data || []).map((d) => [d.name, num(d.total_value?.value)]));
  try {
    return read(await graph(`/${igId}/insights`, { ...params, metric: IG_TOTAL_METRICS.join(',') }, token));
  } catch {
    const out = {};
    for (const m of IG_TOTAL_METRICS) {
      try { Object.assign(out, read(await graph(`/${igId}/insights`, { ...params, metric: m }, token))); } catch (e) {
        if (m === 'views' || m === 'total_interactions') warnings.push(`Instagram ${m}: ${short(e)}`);
      }
    }
    return out;
  }
}

function igEngagement(t) {
  if (typeof t.total_interactions === 'number') return t.total_interactions;
  const parts = [t.likes, t.comments, t.shares, t.saves].filter((v) => typeof v === 'number');
  return parts.length ? parts.reduce((a, b) => a + b, 0) : undefined;
}

export async function syncInstagram(acct, secret) {
  const token = secret.pageToken;
  const id = acct.externalId;
  const warnings = [];
  const info = await graph(`/${id}`, {
    fields: 'username,name,followers_count,media_count,profile_picture_url',
  }, token);

  const daily = new Map();

  // New followers per day (Instagram only keeps the last 30 days of this).
  try {
    const r = await graph(`/${id}/insights`, {
      metric: 'follower_count', period: 'day', since: unixDay(29), until: unixDay(0),
    }, token);
    for (const v of r.data?.[0]?.values || []) mergeDaily(daily, dayOf(v.end_time), 'newFollowers', num(v.value));
  } catch (e) {
    warnings.push(`Instagram new followers: ${short(e)}`);
  }

  // Daily views, if the API offers them as a time series for this account.
  try {
    const r = await graph(`/${id}/insights`, {
      metric: 'views', period: 'day', since: unixDay(29), until: unixDay(0),
    }, token);
    for (const v of r.data?.[0]?.values || []) mergeDaily(daily, dayOf(v.end_time), 'views', num(v.value));
  } catch {
    // Expected for many accounts: views are total_value-only. Totals below still work.
  }

  // Period totals (each API window is at most 30 days; 90 days = three windows).
  const explicit = {};
  const w7 = await igTotals(id, token, 7, 0, warnings);
  const w30 = await igTotals(id, token, 30, 0, []);
  const w60 = await igTotals(id, token, 60, 30, []);
  const w90 = await igTotals(id, token, 90, 60, []);
  const add = (...ts) => {
    const out = {};
    for (const k of ['views', 'engagement']) {
      const vals = ts.map((t) => (k === 'engagement' ? igEngagement(t) : t[k])).filter((v) => typeof v === 'number');
      if (vals.length === ts.length) out[k] = vals.reduce((a, b) => a + b, 0);
    }
    return out;
  };
  explicit[7] = add(w7);
  explicit[30] = add(w30);
  explicit[90] = add(w30, w60, w90);

  // Recent posts with likes/comments; views for the top few.
  let topPosts = [];
  try {
    const media = await graph(`/${id}/media`, {
      fields: 'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count',
      limit: 30,
    }, token);
    topPosts = (media.data || []).map((m) => ({
      id: m.id,
      title: (m.caption || '').slice(0, 140),
      url: m.permalink,
      thumb: m.thumbnail_url || (m.media_type === 'VIDEO' ? '' : m.media_url) || '',
      date: m.timestamp,
      type: m.media_product_type || m.media_type,
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
    }));
    const best = [...topPosts].sort((a, b) => (b.likes + b.comments) - (a.likes + a.comments)).slice(0, 6);
    for (const p of best) {
      try {
        const r = await graph(`/${p.id}/insights`, { metric: 'views' }, token);
        p.views = num(r.data?.[0]?.values?.[0]?.value ?? r.data?.[0]?.total_value?.value);
      } catch { /* some media types have no views metric */ }
    }
  } catch (e) {
    warnings.push(`Instagram posts: ${short(e)}`);
  }

  const dailyRows = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    profile: {
      name: info.name || info.username,
      handle: info.username ? `@${info.username}` : undefined,
      avatar: info.profile_picture_url,
    },
    totals: { followers: info.followers_count ?? null, posts: info.media_count ?? null },
    daily: dailyRows,
    periods: buildPeriods(dailyRows, explicit),
    topPosts,
    warnings,
  };
}

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} secret in the GitHub repo`);
  return v;
}
