// YouTube Data API (channel stats, video details) + YouTube Analytics API (daily numbers).

import { getJson, ymd, mergeDaily, short } from './util.mjs';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

async function tokenRequest(params) {
  return getJson(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: need('GOOGLE_CLIENT_ID'),
      client_secret: need('GOOGLE_CLIENT_SECRET'),
      ...params,
    }),
  });
}

function api(base, path, params, accessToken) {
  const u = new URL(base + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
  return getJson(u, { headers: { Authorization: `Bearer ${accessToken}` } });
}
const yt = (path, params, t) => api('https://www.googleapis.com/youtube/v3', path, params, t);
const yta = (params, t) => api('https://youtubeanalytics.googleapis.com/v2', '/reports', params, t);

/** Exchange the OAuth `code` for a refresh token and identify the channel it belongs to. */
export async function connectYouTube(code, redirectUri) {
  const tok = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: 'authorization_code' });
  if (!tok.refresh_token) {
    throw new Error('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.');
  }
  const ch = await yt('/channels', { part: 'snippet', mine: true }, tok.access_token);
  const c = ch.items?.[0];
  if (!c) throw new Error('This Google account has no YouTube channel.');
  return [{
    id: `yt_${c.id}`,
    platform: 'youtube',
    externalId: c.id,
    name: c.snippet.title,
    handle: c.snippet.customUrl || '',
    avatar: c.snippet.thumbnails?.medium?.url || c.snippet.thumbnails?.default?.url || '',
    url: c.snippet.customUrl ? `https://youtube.com/${c.snippet.customUrl}` : `https://youtube.com/channel/${c.id}`,
    secret: { refreshToken: tok.refresh_token },
  }];
}

export async function syncYouTube(acct, secret) {
  const warnings = [];
  let access;
  try {
    access = (await tokenRequest({ refresh_token: secret.refreshToken, grant_type: 'refresh_token' })).access_token;
  } catch (e) {
    throw new Error(`YouTube login expired or was revoked — reconnect this channel (${short(e)})`);
  }

  const ch = await yt('/channels', { part: 'snippet,statistics,contentDetails', mine: true }, access);
  const c = ch.items?.[0];
  if (!c) throw new Error('Channel not found for this login');
  const stats = c.statistics || {};

  // Daily numbers for the last 90 days. Analytics usually lags 1–2 days.
  const daily = new Map();
  try {
    const r = await yta({
      ids: 'channel==MINE',
      startDate: ymd(91),
      endDate: ymd(0),
      metrics: 'views,estimatedMinutesWatched,likes,comments,shares,subscribersGained,subscribersLost',
      dimensions: 'day',
      sort: 'day',
    }, access);
    const idx = Object.fromEntries((r.columnHeaders || []).map((h, i) => [h.name, i]));
    for (const row of r.rows || []) {
      const date = row[idx.day];
      mergeDaily(daily, date, 'views', row[idx.views]);
      mergeDaily(daily, date, 'watchMinutes', row[idx.estimatedMinutesWatched]);
      mergeDaily(daily, date, 'engagement', (row[idx.likes] || 0) + (row[idx.comments] || 0) + (row[idx.shares] || 0));
      mergeDaily(daily, date, 'newFollowers', (row[idx.subscribersGained] || 0) - (row[idx.subscribersLost] || 0));
    }
  } catch (e) {
    warnings.push(`YouTube Analytics: ${short(e)}`);
  }

  // Every upload from the last year (up to 100) with lifetime stats, plus
  // 90-day watch time and shares from Analytics where available.
  let posts = [];
  try {
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    const cutoff = Date.now() - 365 * 86400000;
    const ids = [];
    let pageToken;
    let done = false;
    while (uploads && !done && ids.length < 100) {
      const r = await yt('/playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: 50, pageToken }, access);
      for (const it of r.items || []) {
        const pub = Date.parse(it.contentDetails?.videoPublishedAt || '');
        if (pub && pub < cutoff) { done = true; break; }
        if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
      }
      pageToken = r.nextPageToken;
      if (!pageToken) done = true;
    }

    const extra = new Map();
    try {
      const r = await yta({
        ids: 'channel==MINE', startDate: ymd(90), endDate: ymd(0),
        metrics: 'views,shares,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained',
        dimensions: 'video', sort: '-views', maxResults: 200,
      }, access);
      const idx = Object.fromEntries((r.columnHeaders || []).map((h, i) => [h.name, i]));
      for (const x of r.rows || []) {
        extra.set(x[idx.video], {
          shares: x[idx.shares], watchMinutes: x[idx.estimatedMinutesWatched], avgViewSecs: x[idx.averageViewDuration],
          avgViewPct: x[idx.averageViewPercentage], subsGained: x[idx.subscribersGained],
        });
      }
    } catch (e) {
      warnings.push(`YouTube per-video analytics: ${short(e)}`);
    }

    for (let i = 0; i < ids.length; i += 50) {
      const vids = await yt('/videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(i, i + 50).join(',') }, access);
      for (const v of vids.items || []) {
        const secs = isoSeconds(v.contentDetails?.duration);
        const st = v.statistics || {};
        const ex = extra.get(v.id) || {};
        posts.push({
          id: v.id,
          title: (v.snippet?.title || '').slice(0, 200),
          caption: `${v.snippet?.title || ''}
${v.snippet?.description || ''}`.slice(0, 1000),
          url: `https://youtube.com/watch?v=${v.id}`,
          thumb: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || '',
          date: v.snippet?.publishedAt,
          type: secs != null && secs <= 180 ? 'short' : 'video',
          duration: secs,
          views: st.viewCount != null ? Number(st.viewCount) : undefined,
          likes: st.likeCount != null ? Number(st.likeCount) : 0,
          comments: st.commentCount != null ? Number(st.commentCount) : 0,
          shares: ex.shares,
          watchMinutes: ex.watchMinutes,
          avgViewSecs: ex.avgViewSecs,
          avgViewPct: ex.avgViewPct,
          subsGained: ex.subsGained,
        });
      }
    }
  } catch (e) {
    warnings.push(`YouTube videos: ${short(e)}`);
  }

  // Where views came from (Shorts feed, search, browse...) over the last 28 days.
  let trafficSources = [];
  try {
    const r = await yta({
      ids: 'channel==MINE', startDate: ymd(28), endDate: ymd(0),
      metrics: 'views,estimatedMinutesWatched', dimensions: 'insightTrafficSourceType', sort: '-views',
    }, access);
    const idx = Object.fromEntries((r.columnHeaders || []).map((h, i) => [h.name, i]));
    trafficSources = (r.rows || []).map((x) => ({
      source: x[idx.insightTrafficSourceType], views: x[idx.views], watchMinutes: x[idx.estimatedMinutesWatched],
    }));
  } catch (e) {
    warnings.push(`YouTube traffic sources: ${short(e)}`);
  }

  return {
    trafficSources,
    profile: {
      name: c.snippet.title,
      handle: c.snippet.customUrl || undefined,
      avatar: c.snippet.thumbnails?.medium?.url || c.snippet.thumbnails?.default?.url,
    },
    totals: {
      followers: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount ?? 0),
      lifetimeViews: Number(stats.viewCount ?? 0),
      posts: Number(stats.videoCount ?? 0),
    },
    daily: [...daily.values()],
    explicit: {},
    posts,
    warnings,
  };
}

/** 'PT1M5S' → 65 */
function isoSeconds(d) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || '');
  if (!m) return null;
  return ((+m[1] || 0) * 86400) + ((+m[2] || 0) * 3600) + ((+m[3] || 0) * 60) + (+m[4] || 0);
}

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} secret in the GitHub repo`);
  return v;
}
