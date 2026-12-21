# Social Analytics — social.shivallix.in

A single dashboard for all the Instagram, Facebook and YouTube accounts.
Everything here runs on free tiers. You need no paid service and no card.

```
 browser (social.shivallix.in)          GitHub Actions (this repo)            Firestore
 ─────────────────────────────          ──────────────────────────            ─────────
 Sign in with Google (2 allowed)
 "Sync now"  ── workflow_dispatch ──▶   sync/index.mjs
                                         ├─ Graph API  (FB Pages, Instagram)
                                         ├─ YouTube Data + Analytics APIs
                                         └─ writes ────────────────────────▶  social_* collections
 dashboard ◀──────────────── live onSnapshot ─────────────────────────────────┘
```

| Piece | Where | Cost |
|---|---|---|
| Web page | Firebase Hosting site `shivallix-social` (project `shivallix-agency-web`) | Spark plan: free |
| Login | Firebase Auth (Google) | free |
| Data | Firestore `social_*` collections in the same project | free tier |
| Sync job | `.github/workflows/sync.yml` | private repo: 2,000 free minutes/month; one sync is about 1 minute |

## One-time setup

### 1. GitHub repo secrets
Add these under **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Where to get it |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Firebase console → shivallix-agency-web → Project settings → Service accounts → **Generate new private key**. Paste the **whole JSON file**, then delete the downloaded file. |
| `META_APP_SECRET` | developers.facebook.com → app *Curiosity Pop Autopost* → App settings → Basic → App secret |
| `GOOGLE_CLIENT_SECRET` | The secret of the OAuth client *Social Dashboard (social.shivallix.in)* in Google Cloud project *My Project 78864*. If you don't have it, open the client and click **Add secret**. |

The Meta app ID and the Google client ID are public, so the workflow has them built in.

### 2. Token for the "Sync now" button
Create a token at GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token:

- Repository access: **Only select repositories** → `shivallix-social`
- Permissions → Repository → **Actions: Read and write**. Nothing else is needed.
- Pick an expiry (for example 1 year).

Then on social.shivallix.in open the gear icon → **GitHub sync token** → paste → Save.

### 3. Connect the accounts
From the gear icon:
- **Connect Facebook + Instagram**: in Meta's dialog, tick every Page and Instagram account you want.
  Instagram accounts must be Business or Creator accounts linked to one of those Pages.
- **Connect YouTube channel**: do this once per channel. Google will show an
  "unverified app" warning; click **Advanced → Go to …**. That's expected until the
  app passes Google's verification, and it works for up to 100 users.

Each connect starts a sync automatically. Use the switches in settings to hide accounts you don't want on the dashboard.

## Day to day
- Press **Sync now**. Fresh numbers show up in about a minute.
- Automatic sync every 4 hours (schedule in `.github/workflows/sync.yml`). The repo is public so Actions minutes are free and unlimited.

## Changing who can sign in
Update **both** places:
1. `web/config.js` → `ALLOWED_EMAILS`. This list only controls what the page shows.
2. Firestore rules → `socialUser()`. This is the real lock. Edit it in the Firebase console
   (Firestore → Rules). Those rules are shared with the agency site, so **don't**
   deploy rules from this repo.

## The page is not deployed from here
The live dashboard is tools.shivallix.in/social. Its source is `tools/social/` in the private repo `shivallix-site`, which goes live
on every push to `main`. The `web/` folder here is the old copy from November 2026. Never deploy it: social.shivallix.in now only
sends visitors to the new address, and a deploy from here would bring the old page back.

The jobs in this repo (sync, auto-post, lead finder, lead research) need no deploy: each run uses what is on `main`.

## What the numbers mean
| Column | Instagram | Facebook Page | YouTube |
|---|---|---|---|
| Followers | `followers_count` | `followers_count` | subscribers |
| New | daily `follower_count` (last 30 days only) | `page_daily_follows_unique` | subscribers gained − lost |
| Views | `views` (totals; per-day isn't offered) | `page_media_view` | views |
| Engagements | `total_interactions` | `page_post_engagements` | likes + comments + shares |

Meta renames insight metrics now and then. The sync tries fallback names and shows
anything it couldn't fetch as a warning on the dashboard. It does not fail the whole sync.

## Firestore layout
- `social_accounts/{id}`: one doc per account (`fb_…`, `ig_…`, `yt_…`), with `enabled` toggled from the UI.
- `social_metrics/{id}`: totals, daily rows (up to 90 days), 7/30/90-day period sums, top posts, follower history.
- `social_sync/status`: state of the current or last sync run.
- `social_config/github`: the Sync button's GitHub token (allowed users only).
- `social_pending/*`: OAuth codes waiting for the next run (browsers can create them, never read them).
- `social_private/{id}`: Page tokens and YouTube refresh tokens. **No browser access**; only the Action can read them.

## Morning lead finder (also in this repo)
- `.github/workflows/finder.yml` runs `sync/finder.mjs` every day at 01:30 UTC (07:00 IST), from the Actions tab, or from the panel's Run now button.
- Targets in `settings/autofinder.targets`, each its own list: city, country (IN by WhatsApp, US/AE by email), niche (`sync/niches.mjs`: restaurants, beauty, clinics, fitness, shops, homes, education, services, hotels or all), lead kind (`nosite`: no website of their own; `social`: only a Facebook/Instagram page; `broken`: website not working; `both`), how many a morning, and an optional Indian-run filter for US/UAE (Indian cuisine/name words). Prospects keep `target` + `targetLabel`, so the panel shows added / messaged / replied per target.
- Old websites (lead kind `old`, Dec 2026): `checkOld()` in `sync/sitecheck.mjs` opens the next slice of listed homepages and keeps ones that work but are clearly dated (no phone layout, Flash or frames, or no https together with a © year 6+ years old). They get `siteOld` (used by the "old website" messages) and score 80, after broken sites (85). Research leaves them in the queue instead of "has a website". Tests: `node sync/sitecheck.test.mjs` (`LIVE=1` for two public pages), run on every pull request.
- Daily counts by pull request: `sync/targets-plan.json` is applied once to the panel's targets by `.github/workflows/targets-plan.yml` when it changes on `main` (`sync/targets-plan.mjs`, stamped `planApplied`, so later panel edits stay).
- Broken websites: `sync/sitecheck.mjs` opens the next slice of listed homepages per target (`siteCursor`) once each and keeps expired/for-sale/suspended/insecure/erroring ones. They get `siteIssue`, used by the "Website not working" messages.
- Data: [Overture Maps](https://overturemaps.org) places (free monthly release, public bucket, read with DuckDB) and, once a Hugging Face read token is saved in the panel (`hfToken`), [Foursquare OS Places](https://huggingface.co/datasets/foursquare/fsq-os-places) (Apache-2.0; `sync/fsq.mjs`, city slices cached in `sync/cache` by actions/cache). Each prospect keeps `sourceData` for attribution.
- Keeps only reachable businesses: an Indian mobile for IN (landlines skipped), an email elsewhere. Skips chains and anything already in `prospects` (place id, phone, email, website, name + city).
- This repo is public: the job logs counts only, never business names, numbers, emails or websites. Nobody is messaged automatically.
- Local check without the database: `node sync/finder.mjs --dry` (`--targets '[{"city":"Houston","country":"US","niche":"restaurants","kind":"both","perDay":10}]'`; `HF_TOKEN=…` for Foursquare).
- An earlier Google Places version was removed (Google Cloud wanted billing plus ID verification).

## Daily YouTube stats file in Drive
Every morning at 6:45 am IST the Apps Script clock (`appscript/Code.gs`, `exportYouTubeStats()`) copies the
YouTube numbers that the sync already saved in Firestore into Google Drive: one file per channel,
`YYYY-MM-DD_<handle>.json`, in the folder **YouTube stats** of the Apps Script's Google account.
Each file has channel totals, the last 90 days day by day, traffic sources for the last 28 days
(Shorts feed, search, ...), subscriber history, and per video: views, likes, comments, shares,
watch time, average view duration and percentage, and subscribers gained.
It costs no GitHub minutes and needs no new YouTube permission. Only channels connected on the
dashboard are included.

Setup (once): switch on "Google Apps Script API" at https://script.google.com/home/usersettings, paste
the new `Code.gs` and `appsscript.json` into the Apps Script project, run `setup()`, and allow the
permissions (Drive: the built-in DriveApp needs the full Drive permission; it only ever writes in the
**YouTube stats** folder. Apps Script projects: so it can update itself). `setup()` runs every check
and logs OK or FAILED with Google's own reason for each.
Run `statsNow()` to make today's files straight away.

## Apps Script updates itself
After that one setup, nothing is pasted again: every 10 minutes `tick()` checks `appscript/` on `main`
and, when it changed, installs the new `Code.gs` and `appsscript.json` through the Apps Script API.
Run `updateNow()` to pull straight away. It refuses a broken manifest or a `Code.gs` without `tick()`
and `selfUpdate_()`. A change that adds a new permission to `appsscript.json` still needs `setup()` run
once more, because Google asks the account owner directly.
