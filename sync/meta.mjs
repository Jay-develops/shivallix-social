// Facebook Pages + Instagram (professional accounts linked to a Page) via the Graph API.
//
// Meta renames and retires insight metrics from time to time, so every metric here
// is looked up from a list of candidates and failures are recorded as warnings
// instead of failing the whole account.

import { getJson, num, unixDay, ymd, mergeDaily, short, pool, DAY } from './util.mjs';

const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;
const POST_DAYS = 365;  // posts newer than this are kept with their stats
const MAX_POSTS = 100;
const FRESH_DAYS = 30;  // per-post insights are re-fetched only for posts this new (older ones barely change)
const CAPTION_MAX = 1000;

/** Carry stats over from the stored copy of an older post, so we don't re-fetch them every sync. */
function reuseStats(p, prevPosts, keys) {
  const old = prevPosts.get(p.id);
  if (!old || Date.parse(p.date) > Date.now() - FRESH_DAYS * DAY) return false;
  if (!keys.some((k) => typeof old[k] === 'number')) return false;
  for (const k of keys) if (typeof old[k] === 'number' && p[k] == null) p[k] = old[k];
  return true;
}

function graph(path, params = {}, token) {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
  if (token) u.searchParams.set('access_token', token);
  return getJson(u);
}

async function paginate(path, params, token, { max = 500, stop } = {}) {
  const out = [];
  let page = await graph(path, params, token);
  for (;;) {
    const data = page.data || [];
    out.push(...data);
    const next = page.paging?.next;
    if (!next || out.length >= max || (stop && data.length && stop(data[data.length - 1]))) break;
    page = await getJson(next);
  }
  return out.slice(0, max);
}

/** Graph `end_time` for a period=day value is the end of that day → step back one day. */
const dayOf = (endTime) => new Date(Date.parse(endTime) - DAY).toISOString().slice(0, 10);
const postCutoff = () => Date.now() - POST_DAYS * DAY;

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
  // The "Ads read" connection (permission ads_read) comes through the same door: keep its personal key for sync/ads.mjs.
  try {
    const granted = (await graph('/me/permissions', {}, longTok.access_token)).data || [];
    if (granted.some((g) => g.permission === 'ads_read' && g.status === 'granted')) {
      accounts.ads = { userToken: longTok.access_token, expiresAt: longTok.expires_in ? Date.now() + longTok.expires_in * 1000 : null };
    }
  } catch { /* the pages below still connect */ }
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

function fbPostType(p) {
  const t = `${p.status_type || ''} ${p.attachments?.data?.[0]?.media_type || ''}`.toLowerCase();
  if (t.includes('video') || t.includes('reel')) return 'video';
  if (t.includes('photo') || t.includes('album')) return 'image';
  if (t.includes('link') || t.includes('share')) return 'link';
  return 'text';
}

export async function syncFacebook(acct, secret, prev = {}) {
  const prevPosts = new Map((prev.posts || []).map((p) => [p.id, p]));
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

  let posts = [];
  try {
    const cutoff = postCutoff();
    const raw = await paginate(`/${acct.externalId}/posts`, {
      fields: 'id,message,created_time,permalink_url,full_picture,status_type,attachments.limit(1){media_type},shares,'
        + 'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)',
      limit: 50,
    }, token, { max: MAX_POSTS, stop: (p) => Date.parse(p.created_time) < cutoff });
    posts = raw.filter((p) => Date.parse(p.created_time) >= cutoff).map((p) => ({
      id: p.id,
      title: (p.message || '').slice(0, 200),
      caption: (p.message || '').slice(0, CAPTION_MAX),
      url: p.permalink_url,
      thumb: p.full_picture || '',
      date: p.created_time,
      type: fbPostType(p),
      likes: p.reactions?.summary?.total_count ?? 0,
      comments: p.comments?.summary?.total_count ?? 0,
      shares: p.shares?.count ?? 0,
    }));
    // Views per post, where Meta offers them.
    let viewMetric = null;
    await pool(posts, 4, async (p) => {
      if (reuseStats(p, prevPosts, ['views'])) return;
      for (const m of viewMetric ? [viewMetric] : ['post_media_view', 'post_impressions']) {
        try {
          const r = await graph(`/${p.id}/insights`, { metric: m }, token);
          const v = num(r.data?.[0]?.values?.[0]?.value);
          if (v != null) { p.views = v; viewMetric = m; return; }
        } catch { /* try next */ }
      }
    });
  } catch (e) {
    warnings.push(`Facebook posts: ${short(e)}`);
  }

  return {
    profile: { name: info.name, avatar: info.picture?.data?.url, url: info.link },
    totals: { followers: info.followers_count ?? info.fan_count ?? null },
    daily: [...daily.values()],
    explicit: {},
    posts,
    warnings,
  };
}

/* ---------------- Instagram ---------------- */

const IG_TOTAL_METRICS = ['views', 'reach', 'total_interactions', 'likes', 'comments', 'shares', 'saves'];

/** total_value insights for [daysAgoFrom, daysAgoTo). Tries all metrics at once, then one by one. */
async function igTotals(igId, token, from, to) {
  // to < 0 means "up to now" (today so far).
  const until = to < 0 ? Math.floor(Date.now() / 1000) : unixDay(to);
  const params = { period: 'day', metric_type: 'total_value', since: unixDay(from), until };
  const read = (r) => Object.fromEntries((r.data || []).map((d) => [d.name, num(d.total_value?.value)]));
  try {
    return read(await graph(`/${igId}/insights`, { ...params, metric: IG_TOTAL_METRICS.join(',') }, token));
  } catch (first) {
    const out = {};
    for (const m of ['views', 'total_interactions', 'likes', 'comments', 'shares', 'saves']) {
      try { Object.assign(out, read(await graph(`/${igId}/insights`, { ...params, metric: m }, token))); } catch { /* skip */ }
    }
    if (!Object.keys(out).length) throw first;
    return out;
  }
}

function igEngagement(t) {
  if (typeof t.total_interactions === 'number') return t.total_interactions;
  const parts = [t.likes, t.comments, t.shares, t.saves].filter((v) => typeof v === 'number');
  return parts.length ? parts.reduce((a, b) => a + b, 0) : undefined;
}

function igPostType(m) {
  const p = (m.media_product_type || '').toUpperCase();
  if (p === 'REELS') return 'reel';
  if (p === 'STORY') return 'story';
  if (m.media_type === 'CAROUSEL_ALBUM') return 'carousel';
  if (m.media_type === 'VIDEO') return 'video';
  return 'image';
}

export async function syncInstagram(acct, secret, prev = {}) {
  const prevPosts = new Map((prev.posts || []).map((p) => [p.id, p]));
  const token = secret.pageToken;
  const id = acct.externalId;
  const warnings = [];
  const info = await graph(`/${id}`, {
    fields: 'username,name,followers_count,media_count,profile_picture_url',
  }, token);

  const daily = new Map();

  // New followers per day (Instagram keeps 30 days, and only for accounts with 100+ followers).
  try {
    const r = await graph(`/${id}/insights`, {
      metric: 'follower_count', period: 'day', since: unixDay(29), until: unixDay(0),
    }, token);
    for (const v of r.data?.[0]?.values || []) mergeDaily(daily, dayOf(v.end_time), 'newFollowers', num(v.value));
  } catch (e) {
    if ((info.followers_count ?? 0) >= 100) warnings.push(`Instagram new followers: ${short(e)}`);
  }

  // Views & engagement per day: Instagram only gives totals, so ask one day at a time.
  // Days already stored are skipped (except today and the last 3, which Meta keeps updating).
  const have = new Map((prev.daily || []).map((r) => [r.date, r]));
  const days = [];
  for (let d = 0; d <= 30; d++) {
    const row = have.get(ymd(d));
    if (d <= 3 || !row || typeof row.views !== 'number') days.push(d);
  }
  let dayErr = null;
  let dayOk = 0;
  // Today so far. Instagram may refuse a partial-day window, so fall back to
  // (yesterday 00:00 → now) minus yesterday's full-day total.
  async function todaySoFar() {
    try {
      return await igTotals(id, token, 0, -1);
    } catch (e1) {
      try {
        const both = await igTotals(id, token, 1, -1);
        const yest = await igTotals(id, token, 1, 0);
        const out = {};
        for (const k of Object.keys(both)) {
          if (typeof both[k] === 'number' && typeof yest[k] === 'number') out[k] = Math.max(0, both[k] - yest[k]);
        }
        if (Object.keys(out).length) return out;
        throw e1;
      } catch (e2) {
        console.log(`  Instagram today-so-far unavailable for ${acct.name}: ${short(e1)} | ${short(e2)}`);
        throw e2;
      }
    }
  }

  await pool(days, 4, async (d) => {
    try {
      const t = d === 0 ? await todaySoFar() : await igTotals(id, token, d, d - 1);
      const date = ymd(d);
      if (typeof t.views === 'number') mergeDaily(daily, date, 'views', t.views);
      const eng = igEngagement(t);
      if (typeof eng === 'number') mergeDaily(daily, date, 'engagement', eng);
      if (typeof t.reach === 'number') mergeDaily(daily, date, 'reach', t.reach);
      dayOk++;
    } catch (e) {
      dayErr = e;
    }
  });
  const explicit = {};
  if (!dayOk && days.length) {
    warnings.push(`Instagram daily views: ${short(dayErr)}`);
    // Fall back to window totals so the tiles still show something.
    for (const range of [7, 30]) {
      try {
        const t = await igTotals(id, token, range, 0);
        explicit[range] = { views: t.views, engagement: igEngagement(t) };
      } catch { /* ignore */ }
    }
  }

  // Every post from the last 90 days, with per-post insights.
  let posts = [];
  try {
    const cutoff = postCutoff();
    const raw = await paginate(`/${id}/media`, {
      fields: 'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count',
      limit: 50,
    }, token, { max: MAX_POSTS, stop: (m) => Date.parse(m.timestamp) < cutoff });
    posts = raw.filter((m) => Date.parse(m.timestamp) >= cutoff).map((m) => ({
      id: m.id,
      title: (m.caption || '').slice(0, 200),
      caption: (m.caption || '').slice(0, CAPTION_MAX),
      url: m.permalink,
      thumb: m.thumbnail_url || (m.media_type === 'VIDEO' ? '' : m.media_url) || '',
      date: m.timestamp,
      type: igPostType(m),
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
    }));
    await pool(posts, 4, async (p) => {
      if (reuseStats(p, prevPosts, ['views', 'reach', 'saves', 'shares'])) return;
      const read = (r) => Object.fromEntries((r.data || []).map((d) => [d.name, num(d.values?.[0]?.value ?? d.total_value?.value)]));
      let ins = {};
      try {
        ins = read(await graph(`/${p.id}/insights`, { metric: 'views,reach,saved,shares,total_interactions' }, token));
      } catch {
        try { ins = read(await graph(`/${p.id}/insights`, { metric: 'views' }, token)); } catch { /* none */ }
      }
      if (typeof ins.views === 'number') p.views = ins.views;
      if (typeof ins.reach === 'number') p.reach = ins.reach;
      if (typeof ins.saved === 'number') p.saves = ins.saved;
      if (typeof ins.shares === 'number') p.shares = ins.shares;
    });
  } catch (e) {
    warnings.push(`Instagram posts: ${short(e)}`);
  }

  return {
    profile: {
      name: info.name || info.username,
      handle: info.username ? `@${info.username}` : undefined,
      avatar: info.profile_picture_url,
    },
    totals: { followers: info.followers_count ?? null, posts: info.media_count ?? null },
    daily: [...daily.values()],
    explicit,
    posts,
    warnings,
  };
}

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} secret in the GitHub repo`);
  return v;
}
