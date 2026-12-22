# Shivallix auto-posts

Carousels and reels for Instagram **@shivallix** and the **Shivallix** Facebook Page, posted by
`.github/workflows/autopost.yml` (`sync/autopost.mjs`):

- The clock (`appscript/Code.gs`) starts the job every half hour from **9:01 am to 9:31 pm IST**, and a last time at 9:51 pm.
  Give a post a time on the hour or half hour between 9:00 am and 9:30 pm IST. Nothing goes out between 10 pm and 9 am.
- One post and one story per run; a late one goes first. A post older than 36 hours is dropped and reported once.
- `queue.json`: every post with its time, caption and media (`media/<id>/`). Images are served to Meta from
  this public repo (`raw.githubusercontent.com`); reel videos are uploaded directly.
- Firestore `social_autopost/{id}` records what went out (post id, link, error). A post is never published twice.
- Firestore `settings/autopost`: `igId`, `fbPageId` (filled in by the first run after Shivallix is connected on
  social.shivallix.in) and `enabled` (must be `true` to post; otherwise the run only reports what it would do).

## Adding posts

1. Make them in `D:/shivallix/marketing/instagram` (carousels: build + render + export, see its SETUP.md;
   reels: `reels/`).
2. `node content/import.mjs` copies them here and schedules them after the last queued post of each market.
3. `node sync/autopost.mjs --dry` checks every file, caption and time, then commit and push.
4. After a change to the job or the clock: `node sync/autopost.test.mjs` (stand-ins, nothing is posted).

Post one queued item right away (test): Actions → *Auto-post Shivallix content* → Run workflow → `only` = its id.
