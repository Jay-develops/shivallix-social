// YouTube Data API (channel stats, video details) + YouTube Analytics API (daily numbers).

import { getJson, ymd, mergeDaily, buildPeriods, short } from './util.mjs';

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

  const ch = await yt('/channels', { part: 'snippet,statistics', mine: true }, access);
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

  // Top videos by views over the last 30 days.
  let topPosts = [];
  try {
    const r = await yta({
      ids: 'channel==MINE',
      startDate: ymd(30),
      endDate: ymd(0),
      metrics: 'views,likes,comments,shares',
      dimensions: 'video',
      sort: '-views',
      maxResults: 10,
    }, access);
    const idx = Object.fromEntries((r.columnHeaders || []).map((h, i) => [h.name, i]));
    const rows = r.rows || [];
    if (rows.length) {
      const vids = await yt('/videos', { part: 'snippet', id: rows.map((x) => x[idx.video]).join(',') }, access);
      const byId = new Map((vids.items || []).map((v) => [v.id, v]));
      topPosts = rows.map((x) => {
        const v = byId.get(x[idx.video]);
        return {
          id: x[idx.video],
          title: v?.snippet?.title || '',
          url: `https://youtube.com/watch?v=${x[idx.video]}`,
          thumb: v?.snippet?.thumbnails?.medium?.url || v?.snippet?.thumbnails?.default?.url || '',
          date: v?.snippet?.publishedAt,
          views: x[idx.views],
          likes: x[idx.likes],
          comments: x[idx.comments],
          shares: x[idx.shares],
        };
      });
    }
  } catch (e) {
    warnings.push(`YouTube top videos: ${short(e)}`);
  }

  const dailyRows = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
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
    daily: dailyRows,
    periods: buildPeriods(dailyRows),
    topPosts,
    warnings,
  };
}

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} secret in the GitHub repo`);
  return v;
}
