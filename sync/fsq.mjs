// Foursquare OS Places (Apache-2.0) from Hugging Face: foursquare/fsq-os-places, a gated dataset.
// Needs a free Hugging Face read token from an account that accepted the dataset's terms
// (saved in the panel: settings/autofinder.hfToken). Each city's slice is saved in sync/cache/ (kept between runs
// by actions/cache), so the big download happens once per city per monthly release, not every morning, and adding
// a city only downloads that city. The release is read file by file with retries: one failed download skips that
// file (reported in `skipped`) instead of switching Foursquare off.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const API = 'https://huggingface.co/api/datasets/foursquare/fsq-os-places/tree/main/release';
const CACHE = new URL('./cache/', import.meta.url);
const COLS = `fsq_place_id, name, latitude, longitude, address, locality, postcode, country,
      CAST(date_created AS VARCHAR) AS date_created, CAST(date_refreshed AS VARCHAR) AS date_refreshed,
      tel, website, email, facebook_id, instagram, fsq_category_labels`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Hugging Face answers "busy" now and then: every network step is tried a few times before Foursquare is given up for the day.
async function retry(fn, tries = 4) {
  for (let a = 1; ; a++) { try { return await fn(a); } catch (e) { if (a >= tries) throw e; await sleep(5000 * a); } }
}
const fsPath = u => decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const boxSig = b => createHash('sha1').update(JSON.stringify([b.s, b.n, b.w, b.e].map(v => v.toFixed(3)))).digest('hex').slice(0, 10);
const inBox = b => `(latitude BETWEEN ${b.s} AND ${b.n} AND longitude BETWEEN ${b.w} AND ${b.e})`;

export async function latestFsqRelease() {
  const r = await fetch(API);
  const j = await r.json().catch(() => []);
  const all = (Array.isArray(j) ? j : []).map(x => (/dt=(\d{4}-\d{2}-\d{2})$/.exec(x.path || '') || [])[1]).filter(Boolean).sort();
  if (!all.length) throw new Error('could not list Foursquare releases');
  return all[all.length - 1];
}

/** Creates table `fsq` in the DuckDB connection with the places inside the given boxes (from cache when possible). */
export async function loadFsq(con, token, boxes) {
  const release = await latestFsqRelease();
  mkdirSync(CACHE, { recursive: true });
  const fileOf = b => new URL(`fsq-${release}-box-${boxSig(b)}.parquet`, CACHE);
  // Old releases and the earlier all-cities files go.
  for (const f of readdirSync(CACHE)) if (f.startsWith('fsq-') && !f.startsWith(`fsq-${release}-box-`)) rmSync(new URL(f, CACHE));

  const missing = boxes.filter(b => !existsSync(fileOf(b)));
  let skipped = 0, files = 0;
  if (missing.length) {
    await con.run(`CREATE OR REPLACE SECRET hf (TYPE huggingface, TOKEN '${String(token).replace(/'/g, '')}')`);
    const list = await retry(() => con.runAndReadAll(`SELECT file FROM glob('hf://datasets/foursquare/fsq-os-places/release/dt=${release}/places/parquet/*.parquet')`));
    const paths = list.getRowObjectsJson().map(r => String(r.file));
    if (!paths.length) throw new Error('no Foursquare files found');
    files = paths.length;
    // the column layout, read from any one file (a different file on each try)
    await retry(a => con.run(`CREATE OR REPLACE TEMP TABLE fsq_new AS SELECT ${COLS} FROM read_parquet('${paths[(a - 1) % paths.length]}') WHERE false`));
    const where = missing.map(inBox).join(' OR ');
    for (const p of paths) {
      let ok = false;
      for (let a = 1; a <= 3 && !ok; a++) {
        try {
          await con.run(`INSERT INTO fsq_new SELECT ${COLS} FROM read_parquet('${p}') WHERE (${where}) AND date_closed IS NULL`);
          ok = true;
        } catch { if (a < 3) await sleep(4000 * a); }
      }
      if (!ok) skipped++;
    }
    if (skipped > files / 4) throw new Error(`Foursquare download failed for ${skipped} of ${files} files`);
    // Save each city's slice. A city whose files partly failed is not saved, so the next run tries it again.
    for (const b of missing) {
      if (skipped) continue;
      await con.run(`COPY (SELECT * FROM fsq_new WHERE ${inBox(b)}) TO '${fsPath(fileOf(b))}' (FORMAT parquet)`);
    }
  }
  const cached = boxes.filter(b => !missing.includes(b) && existsSync(fileOf(b))).map(b => `SELECT * FROM read_parquet('${fsPath(fileOf(b))}')`);
  const parts = [...cached, ...(missing.length ? ['SELECT * FROM fsq_new'] : [])];
  await con.run(`CREATE OR REPLACE TABLE fsq AS SELECT DISTINCT ON (fsq_place_id) * FROM (${parts.join(' UNION ALL ')})`);
  return { release, cached: !missing.length, skipped, files };
}
