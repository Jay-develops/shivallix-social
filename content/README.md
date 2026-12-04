# Shivallix auto-posts

Carousels and reels for Instagram **@shivallix** and the **Shivallix** Facebook Page, posted by
`.github/workflows/autopost.yml` (`sync/autopost.mjs`):

- India posts at **7:35 pm IST** (14:05 UTC), US posts at **6:35 pm Central** (00:35 UTC). One per market a day.
- `queue.json`: every post with its time, caption and media (`media/<id>/`). Images are served to Meta from
  this public repo (`raw.githubusercontent.com`); reel videos are uploaded directly.
- Firestore `social_autopost/{id}` records what went out (post id, link, error). A post is never published twice.
- Firestore `settings/autopost`: `igId`, `fbPageId` (filled in by the first run after Shivallix is connected on
  social.shivallix.in) and `enabled` (must be `true` to post; otherwise the run only reports what it would do).

## Adding posts

1. Make them in `D:/shivallix/marketing/instagram` (carousels: build + render + export, see its SETUP.md;
   reels: `reels/`).
2. `node content/import.mjs` copies them here and schedules them after the last queued post of each market.
3. `node sync/autopost.mjs --dry` checks every file and caption, then commit and push.

Post one queued item right away (test): Actions → *Auto-post Shivallix content* → Run workflow → `only` = its id.
