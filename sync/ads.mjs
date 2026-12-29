// Ad numbers for the "Ads" tab of tools.shivallix.in/invitations (Jay, 29 Dec 2026: "so I don't need to open Ads Manager").
//
// Reads the ad account with the key from the "Ads read" connection (permission ads_read only: it can read, never
// change an ad or spend money) and writes one document, social_sync/ads, that the page shows.
// The key is in social_private/ads_user, which no browser can read. It is a personal key and lasts about 60 days:
// the page says so when it has to be connected again.
//
// node ads.mjs            one run
// Only reads. Nothing here starts, stops or edits an ad.

import admin from 'firebase-admin';
import { getJson, short } from './util.mjs';

const VER = process.env.GRAPH_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${VER}`;
// Which ad account: social_config/ads { account } in Firestore, written by the page. Not in this file, because this repo is public.

if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Missing FIREBASE_SERVICE_ACCOUNT.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });
const OUT = db.doc('social_sync/ads');
// The log of this repo is public: only the state goes there, never money, names or account numbers.
const clean = (t) => String(t).replace(/\d{6,}/g, '#').replace(/[\r\n]+/g, ' ');
const say = (t) => console.log(`::notice title=Ads::${clean(t)}`);

const graph = (path, params, token) => {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params || {})) if (v != null) u.searchParams.set(k, String(v));
  u.searchParams.set('access_token', token);
  return getJson(u);
};
async function all(path, params, token, max = 500) {
  const rows = []; let page = await graph(path, params, token);
  for (;;) {
    rows.push(...(page.data || []));
    const next = page.paging?.next; if (!next || rows.length >= max) break;
    page = await getJson(next);
  }
  return rows;
}
const n = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
/** Money comes in the smallest unit (paise) for budgets and balances, in rupees for spend. */
const minor = (v) => (n(v) == null ? null : n(v) / 100);
const act = (list, ...types) => { for (const t of types) { const a = (list || []).find((x) => x.action_type === t); if (a) return n(a.value); } return null; };

const FIELDS = 'spend,impressions,reach,inline_link_clicks,actions,video_play_actions,video_thruplay_watched_actions';
function numbers(r = {}) {
  return {
    spend: n(r.spend) || 0,
    shown: n(r.impressions) || 0,
    people: n(r.reach) || 0,
    clicks: n(r.inline_link_clicks) || 0,
    pageViews: act(r.actions, 'landing_page_view') || 0,
    sawFilm: act(r.actions, 'offsite_conversion.fb_pixel_add_to_cart', 'add_to_cart', 'omni_add_to_cart') || 0,
    paid: act(r.actions, 'offsite_conversion.fb_pixel_purchase', 'purchase', 'omni_purchase') || 0,
    plays: act(r.video_play_actions, 'video_view') || 0,
    watched: act(r.video_thruplay_watched_actions, 'video_view') || 0,
  };
}

async function main() {
  const secret = (await db.doc('social_private/ads_user').get()).data();
  if (!secret?.userToken) {
    await OUT.set({ state: 'not_connected', message: 'Not connected yet. Press "Connect the ad account" once.', at: Date.now() }, { merge: true });
    say('No ads key saved yet.'); return;
  }
  const ACCOUNT = String((await db.doc('social_config/ads').get()).data()?.account || process.env.AD_ACCOUNT || '').replace(/\D/g, '');
  if (!ACCOUNT) { await OUT.set({ state: 'not_connected', message: 'No ad account chosen yet. Press "Connect the ad account" once.', at: Date.now() }, { merge: true }); say('Key saved, but no ad account chosen.'); return; }
  const token = secret.userToken, id = `act_${ACCOUNT}`, warnings = [];
  const safe = async (label, fn, fallback) => { try { return await fn(); } catch (e) { warnings.push(`${label}: ${short(e)}`); say(`${label} failed: ${short(e)}`); return fallback; } };

  let account;
  try {
    account = await graph(`/${id}`, { fields: 'name,account_status,disable_reason,currency,balance,amount_spent,spend_cap,is_prepay_account,funding_source_details' }, token);
  } catch (e) {
    const gone = e.status === 400 || e.status === 401 || /OAuth|token|session/i.test(String(e.message));
    await OUT.set({ state: gone ? 'expired' : 'error', message: gone ? 'The connection has ended. Press "Connect the ad account" again.' : short(e), at: Date.now() }, { merge: true });
    say(`Account read failed: ${short(e)}`); process.exit(gone ? 0 : 1);
  }

  const ins = (label, more, fields = FIELDS) => safe(label, () => all(`/${id}/insights`, { level: 'ad', fields: `ad_id,${fields}`, limit: 200, ...more }, token, 3000), []);
  const SPLIT = 'spend,impressions,inline_link_clicks,actions';
  const [campaigns, adsets, ads, total, today, daily, place, region, age] = await Promise.all([
    safe('Campaigns', () => all(`/${id}/campaigns`, { fields: 'name,objective,effective_status,lifetime_budget,daily_budget,budget_remaining,start_time,stop_time', limit: 50 }, token), []),
    safe('Ad sets', () => all(`/${id}/adsets`, { fields: 'name,campaign_id,effective_status,start_time,end_time,daily_budget,lifetime_budget', limit: 100 }, token), []),
    safe('Ads', () => all(`/${id}/ads`, { fields: 'name,campaign_id,adset_id,effective_status,issues_info,ad_review_feedback,created_time,creative.thumbnail_width(240).thumbnail_height(240){thumbnail_url}', limit: 100 }, token), []),
    ins('Numbers, all days', { date_preset: 'maximum' }),
    ins('Numbers, today', { date_preset: 'today' }),
    ins('Numbers, day by day', { date_preset: 'last_90d', time_increment: 1 }), // Facebook leaves today out here
    ins('Places', { date_preset: 'maximum', breakdowns: 'publisher_platform,platform_position' }, SPLIT),
    ins('States', { date_preset: 'maximum', breakdowns: 'region' }, SPLIT),
    ins('Age', { date_preset: 'maximum', breakdowns: 'age,gender' }, SPLIT),
  ]);
  const byAd = (rows) => Object.fromEntries(rows.map((r) => [r.ad_id, numbers(r)]));
  const T = byAd(total), setOf = Object.fromEntries(adsets.map((x) => [x.id, x])), campOf = Object.fromEntries(campaigns.map((c) => [c.id, c]));
  const istDay = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const split = (rows, name) => rows.map((r) => { const x = numbers(r); return { ad: r.ad_id, name: name(r), spend: x.spend, shown: x.shown, clicks: x.clicks, sawFilm: x.sawFilm, paid: x.paid }; }).sort((x, y) => y.spend - x.spend).slice(0, 600);

  // Every ad with its own days, so the page can filter by itself. Nothing is added up here.
  const doc = {
    v: 2, state: 'ok', message: '', at: Date.now(), today: istDay, warnings,
    keyEnds: secret.expiresAt || null,
    account: { id: ACCOUNT, name: account.name || '', status: n(account.account_status), prepaid: account.is_prepay_account === true, funds: account.funding_source_details?.display_string || '' },
    campaigns: campaigns.map((c) => ({
      id: c.id, name: c.name, status: c.effective_status, goal: c.objective,
      budget: minor(c.lifetime_budget) || null, perDay: minor(c.daily_budget) || null, left: minor(c.budget_remaining), start: c.start_time || null, stop: c.stop_time || null,
    })),
    ads: ads.map((x) => ({
      id: x.id, name: x.name, status: x.effective_status, campaignId: x.campaign_id, campaign: campOf[x.campaign_id]?.name || '', set: setOf[x.adset_id]?.name || '',
      start: setOf[x.adset_id]?.start_time || null, end: setOf[x.adset_id]?.end_time || null, made: x.created_time || null, picture: x.creative?.thumbnail_url || '',
      problem: (x.issues_info || []).map((i) => i.error_summary || i.error_message).filter(Boolean).join(' ') || Object.keys(x.ad_review_feedback?.global || {}).join(', ') || '',
      all: T[x.id] || numbers(),
    })),
    days: [...daily.filter((r) => r.date_start !== istDay), ...today.map((r) => ({ ...r, date_start: istDay }))].map((r) => ({ ad: r.ad_id, day: r.date_start, ...numbers(r) })),
    places: split(place, (r) => `${r.publisher_platform}|${r.platform_position}`), states: split(region, (r) => r.region), ages: split(age, (r) => `${r.age}|${r.gender}`),
  };
  await OUT.set(doc);
  say(`Numbers written: ${doc.ads.length} ad(s), ${doc.campaigns.length} campaign(s), ${warnings.length} warning(s).`);
}

main().catch(async (e) => { say(`Stopped: ${short(e)}`); try { await OUT.set({ state: 'error', message: short(e), at: Date.now() }, { merge: true }); } catch { /* nothing more to do */ } process.exit(1); });
