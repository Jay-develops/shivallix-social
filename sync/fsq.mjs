// Foursquare OS Places (Apache-2.0) from Hugging Face: foursquare/fsq-os-places, a gated dataset.
// Needs a free Hugging Face read token from an account that accepted the dataset's terms
// (saved in the panel: settings/autofinder.hfToken). The city slices are saved in sync/cache/ (kept between runs
// by actions/cache), so the big download happens once per monthly release, not every morning.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const API = 'https://huggingface.co/api/datasets/foursquare/fsq-os-places/tree/main/release';
const CACHE = new URL('./cache/', import.meta.url);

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
  const sig = createHash('sha1').update(JSON.stringify(boxes.map(b => [b.s, b.n, b.w, b.e].map(v => v.toFixed(3))))).digest('hex').slice(0, 10);
  const file = new URL(`fsq-${release}-${sig}.parquet`, CACHE);
  const path = decodeURIComponent(file.pathname).replace(/^\/([A-Za-z]:)/, '$1');
  if (existsSync(file)) {
    await con.run(`CREATE OR REPLACE TABLE fsq AS SELECT * FROM read_parquet('${path}')`);
    return { release, cached: true };
  }
  await con.run(`CREATE OR REPLACE SECRET hf (TYPE huggingface, TOKEN '${String(token).replace(/'/g, '')}')`);
  const where = boxes.map(b => `(latitude BETWEEN ${b.s} AND ${b.n} AND longitude BETWEEN ${b.w} AND ${b.e})`).join(' OR ');
  await con.run(`CREATE OR REPLACE TABLE fsq AS SELECT fsq_place_id, name, latitude, longitude, address, locality, postcode, country,
      CAST(date_created AS VARCHAR) AS date_created, CAST(date_refreshed AS VARCHAR) AS date_refreshed,
      tel, website, email, facebook_id, instagram, fsq_category_labels
    FROM read_parquet('hf://datasets/foursquare/fsq-os-places/release/dt=${release}/places/parquet/*.parquet')
    WHERE (${where}) AND date_closed IS NULL`);
  mkdirSync(CACHE, { recursive: true });
  for (const f of readdirSync(CACHE)) if (f.startsWith('fsq-')) rmSync(new URL(f, CACHE));
  await con.run(`COPY fsq TO '${path}' (FORMAT parquet)`);
  return { release, cached: false };
}
