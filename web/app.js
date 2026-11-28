import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, onSnapshot, setDoc, updateDoc, addDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ALLOWED_EMAILS, SITE_URL, META, GOOGLE, GITHUB } from './config.js';
import * as IN from './insights.js';

// If the browser served an older cached page with this newer script, reload once
// from the network instead of rendering a broken page.
if (!document.getElementById('filterbar')) {
  if (!sessionStorage.getItem('social.reloaded')) {
    sessionStorage.setItem('social.reloaded', '1');
    const q = new URLSearchParams(location.search);
    q.set('fresh', Date.now());
    location.replace(`${location.pathname}?${q}${location.hash}`);
  }
  throw new Error('Stale page in cache; reloading.');
}
sessionStorage.removeItem('social.reloaded');
{
  const q = new URLSearchParams(location.search);
  if (q.has('fresh')) {
    q.delete('fresh');
    history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}${location.hash}`);
  }
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const PLATFORMS = {
  instagram: { label: 'Instagram', color: '--p-instagram' },
  facebook: { label: 'Facebook', color: '--p-facebook' },
  youtube: { label: 'YouTube', color: '--p-youtube' },
};
const PLATFORM_ORDER = ['instagram', 'facebook', 'youtube'];
const METRIC_LABEL = {
  views: 'Views', engagement: 'Engagements', reach: 'Reach', newFollowers: 'New followers',
  watchMinutes: 'Watch time (hrs)', posts: 'Posts published', followers: 'Followers',
  engRate: 'Engagement rate', avgViews: 'Avg views / post',
};
const TYPE_LABEL = { reel: 'Reel', video: 'Video', short: 'Short', image: 'Image', carousel: 'Carousel', text: 'Text', link: 'Link', story: 'Story' };

const DEFAULT_F = { range: '30', from: '', to: '', platforms: [...PLATFORM_ORDER], accounts: null, compare: true };
const DEFAULT_V = {
  tMetric: 'views', tSplit: 'platform', tInterval: 'day', bMetric: 'views',
  sortKey: 'views', sortDir: 'desc', tableSearch: '',
  pSearch: '', pType: 'all', pSort: 'recent', pMin: '0', pLimit: '24', pView: 'grid',
  ciMetric: 'views', ciTop: '10', flSplit: 'platform',
  aMetric: 'views', aInterval: 'day', aSort: 'views', vs: '',
};

const state = {
  user: null,
  f: structuredClone(DEFAULT_F),
  v: { ...DEFAULT_V },
  accounts: new Map(),
  metrics: new Map(),
  sync: null,
  github: null,
  unsub: [],
  charts: {},
};

/* ================= views & helpers ================= */

function show(view) {
  for (const v of ['loading', 'signin', 'denied', 'app']) $(`#view-${v}`).hidden = v !== view;
}

function toast(msg, ms = 4000) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

const isAllowed = (u) => !!u && u.emailVerified && ALLOWED_EMAILS.includes((u.email || '').toLowerCase());

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
function fmt(v) { return v == null || Number.isNaN(v) ? '—' : (Math.abs(v) < 10000 ? Math.round(v).toLocaleString() : compact.format(v)); }
function fmtFull(v) { return v == null || Number.isNaN(v) ? '—' : Math.round(v).toLocaleString(); }
function pct(v, digits = 1) { return v == null || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(digits)}%`; }
function fmtMetric(key, v) {
  if (v == null || Number.isNaN(v)) return '—';
  if (key === 'engRate') return pct(v);
  if (key === 'watchMinutes') return `${fmt(v / 60)} h`;
  return fmt(v);
}
function timeAgo(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
const sum = (arr) => { const n = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)); return n.length ? n.reduce((a, b) => a + b, 0) : null; };

/* ---------- dates (local calendar days, 'YYYY-MM-DD') ---------- */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 86400000);
const todayIso = () => iso(new Date());
const postDay = (p) => (p.date ? iso(new Date(p.date)) : null);
const shortDate = (s) => parseIso(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function earliestDataDate() {
  let min = null;
  for (const m of state.metrics.values()) {
    const d = m.daily?.[0]?.date;
    if (d && (!min || d < min)) min = d;
    for (const p of m.posts || []) { const pd = postDay(p); if (pd && (!min || pd < min)) min = pd; }
  }
  return min || addDays(todayIso(), -90);
}

/** Resolve the selected range into { from, to, label, preset } plus the previous period. */
function resolveRange() {
  const r = state.f.range;
  const today = todayIso();
  const yesterday = addDays(today, -1);
  let from; let to; let label; let preset = null;
  if (/^\d+$/.test(r)) {
    const n = Number(r);
    to = yesterday; from = addDays(to, -(n - 1)); label = `Last ${n} days`; preset = n;
  } else if (r === 'today') {
    from = today; to = today; label = 'Today';
  } else if (r === 'yesterday') {
    from = yesterday; to = yesterday; label = 'Yesterday';
  } else if (r === 'this-month') {
    const d = new Date(); from = iso(new Date(d.getFullYear(), d.getMonth(), 1)); to = today; label = 'This month';
  } else if (r === 'last-month') {
    const d = new Date(); from = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)); to = iso(new Date(d.getFullYear(), d.getMonth(), 0)); label = 'Last month';
  } else if (r === 'this-year') {
    from = `${new Date().getFullYear()}-01-01`; to = today; label = 'This year';
  } else if (r === 'all') {
    from = earliestDataDate(); to = today; label = 'All time';
  } else {
    from = state.f.from || addDays(yesterday, -29); to = state.f.to || yesterday;
    if (from > to) [from, to] = [to, from];
    label = `${shortDate(from)} – ${shortDate(to)}`;
  }
  const len = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(len - 1));
  return { from, to, label, preset, len, prevFrom, prevTo };
}

/* ================= auth ================= */

$('#btn-signin').addEventListener('click', async () => {
  $('#signin-error').hidden = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code !== 'auth/popup-closed-by-user') {
      $('#signin-error').textContent = e.message;
      $('#signin-error').hidden = false;
    }
  }
});
$('#btn-signout-denied').addEventListener('click', () => signOut(auth));
$('#btn-user').addEventListener('click', () => {
  const b = $('#btn-user');
  if (b.dataset.armed) { delete b.dataset.armed; signOut(auth); return; }
  b.dataset.armed = '1';
  toast(`Signed in as ${state.user?.email}. Click your avatar again to sign out.`);
  setTimeout(() => delete b.dataset.armed, 4000);
});

// Local layout preview with made-up numbers: http://localhost:5000/?demo
const DEMO = location.hostname === 'localhost' && new URLSearchParams(location.search).has('demo');

onAuthStateChanged(auth, async (user) => {
  if (DEMO) { loadDemo(); return; }
  state.unsub.forEach((u) => u());
  state.unsub = [];
  state.user = user;
  if (!user) { show('signin'); return; }
  if (!isAllowed(user)) {
    $('#denied-email').textContent = user.email;
    show('denied');
    return;
  }
  $('#user-photo').src = user.photoURL || '';
  $('#user-initial').textContent = user.photoURL ? '' : (user.email || '?')[0].toUpperCase();
  show('app');
  subscribe();
  await handleOAuthCallback();
});

/* ================= data ================= */

function subscribe() {
  state.unsub.push(onSnapshot(collection(db, 'social_accounts'), (snap) => {
    state.accounts = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    renderAll();
    renderAccountList();
  }, (e) => showBanner(`Can't read accounts: ${e.message}`, true)));

  state.unsub.push(onSnapshot(collection(db, 'social_metrics'), (snap) => {
    state.metrics = new Map(snap.docs.map((d) => [d.id, d.data()]));
    renderAll();
  }));

  state.unsub.push(onSnapshot(doc(db, 'social_sync', 'status'), (snap) => {
    state.sync = snap.exists() ? snap.data() : null;
    renderSync();
  }));

  state.unsub.push(onSnapshot(doc(db, 'social_config', 'github'), (snap) => {
    state.github = snap.exists() ? snap.data() : null;
    $('#gh-status').textContent = state.github?.token ? 'Token saved.' : 'No token saved yet.';
  }));
}

/* ================= sync (GitHub Actions) ================= */

async function triggerSync(reason = 'manual') {
  const token = state.github?.token;
  if (!token) {
    openDrawer();
    toast('Save a GitHub token in settings first.');
    return false;
  }
  const owner = state.github?.owner || GITHUB.owner;
  const repo = state.github?.repo || GITHUB.repo;
  const btn = $('#btn-sync');
  btn.disabled = true;
  btn.classList.add('is-busy');
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/workflows/${GITHUB.workflow}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: GITHUB.ref, inputs: { reason } }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`GitHub said ${res.status}: ${body.slice(0, 160)}`);
    }
    state.localQueuedAt = Date.now();
    renderSync();
    toast('Sync started. Numbers update here in about a minute.');
    return true;
  } catch (e) {
    showBanner(`Couldn't start the sync. ${e.message}`, true);
    btn.disabled = false;
    btn.classList.remove('is-busy');
    return false;
  }
}
$('#btn-sync').addEventListener('click', () => triggerSync('manual'));

function renderSync() {
  const s = state.sync;
  const btn = $('#btn-sync');
  const startedAt = s?.startedAt?.toMillis?.() || 0;
  const running = s?.state === 'running' && Date.now() - startedAt < 15 * 60 * 1000;
  const queued = !!state.localQueuedAt && Date.now() - state.localQueuedAt < 5 * 60 * 1000
    && !(startedAt && startedAt >= state.localQueuedAt - 60000);

  btn.disabled = !!(running || queued);
  btn.classList.toggle('is-busy', !!(running || queued));
  btn.querySelector('span').textContent = running ? 'Syncing…' : queued ? 'Starting…' : 'Sync now';

  const line = $('#sync-line');
  if (running) line.textContent = s.message || 'Syncing…';
  else if (queued) line.textContent = 'Waiting for GitHub to start the sync…';
  else if (s?.finishedAt) line.textContent = `Last synced ${timeAgo(s.finishedAt.toMillis())}`;
  else line.textContent = 'Not synced yet';

  if (s?.state === 'error' && !running && !queued) {
    showBanner(`Last sync failed: ${esc(s.message || 'unknown error')}${s.runUrl ? ` · <a href="${esc(s.runUrl)}" target="_blank" rel="noopener">see log</a>` : ''}`, true, true);
  } else if (s?.state === 'done' && s.warnings?.length && !running) {
    showBanner(`Synced with ${s.warnings.length} warning${s.warnings.length > 1 ? 's' : ''}: ${esc(s.warnings.slice(0, 2).join(' · '))}${s.warnings.length > 2 ? ' …' : ''}`, false, true);
  } else {
    $('#sync-banner').hidden = true;
  }
  if (queued) setTimeout(renderSync, 5000);
}

function showBanner(html, isError = false, trusted = false) {
  const b = $('#sync-banner');
  b.innerHTML = trusted ? html : esc(html);
  b.classList.toggle('is-error', isError);
  b.hidden = false;
}

/* ================= OAuth connect flows ================= */

const META_REDIRECT = `${SITE_URL}/auth/meta/callback`;
const YT_REDIRECT = `${SITE_URL}/auth/youtube/callback`;

function newState(kind) {
  const s = `${kind}.${crypto.getRandomValues(new Uint32Array(4)).join('')}`;
  sessionStorage.setItem('oauth_state', s);
  return s;
}

$('#btn-connect-meta').addEventListener('click', () => {
  const u = new URL(`https://www.facebook.com/${META.graphVersion}/dialog/oauth`);
  u.search = new URLSearchParams({
    client_id: META.appId, redirect_uri: META_REDIRECT, config_id: META.configId,
    response_type: 'code', state: newState('meta'),
  });
  location.href = u.toString();
});

$('#btn-connect-yt').addEventListener('click', () => {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: GOOGLE.clientId, redirect_uri: YT_REDIRECT, response_type: 'code',
    scope: GOOGLE.scopes.join(' '), access_type: 'offline', prompt: 'consent select_account',
    include_granted_scopes: 'true', state: newState('youtube'),
  });
  location.href = u.toString();
});

async function handleOAuthCallback() {
  const m = location.pathname.match(/^\/auth\/(meta|youtube)\/callback\/?$/);
  if (!m) return;
  const type = m[1];
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const err = params.get('error_description') || params.get('error') || params.get('error_message');
  const expected = sessionStorage.getItem('oauth_state');
  sessionStorage.removeItem('oauth_state');
  history.replaceState(null, '', '/');

  if (err) { showBanner(`Connect cancelled: ${err}`, true); return; }
  if (!code || !expected || params.get('state') !== expected || !expected.startsWith(type)) {
    showBanner('That connect link was invalid or expired. Please try again from settings.', true);
    return;
  }
  try {
    await addDoc(collection(db, 'social_pending'), {
      type, code, redirectUri: type === 'meta' ? META_REDIRECT : YT_REDIRECT,
      createdBy: state.user.email, createdAt: serverTimestamp(),
    });
  } catch (e) {
    showBanner(`Couldn't save the connection: ${e.message}`, true);
    return;
  }
  const ok = await triggerSync(`connect-${type}`);
  if (ok) toast(`${type === 'meta' ? 'Facebook + Instagram' : 'YouTube'} connected. Pulling the first numbers now…`, 6000);
}

/* ================= settings drawer ================= */

function openDrawer() {
  $('#drawer').hidden = false;
  $('.drawer-panel').scrollTop = 0;
  $('.drawer-head [data-close-drawer]').focus();
}
function closeDrawer() { $('#drawer').hidden = true; }
$('#btn-settings').addEventListener('click', openDrawer);
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-drawer]')) closeDrawer();
  if (e.target.closest('[data-open-settings]')) openDrawer();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#drawer').hidden) closeDrawer();
  if (!$('#acct-popover').hidden) toggleAcctPopover(false);
});
$('#gh-repo-label').textContent = `${GITHUB.owner}/${GITHUB.repo}`;

$('#gh-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = $('#gh-token').value.trim();
  if (!token) return;
  try {
    await setDoc(doc(db, 'social_config', 'github'), {
      token, owner: GITHUB.owner, repo: GITHUB.repo, updatedBy: state.user.email, updatedAt: serverTimestamp(),
    }, { merge: true });
    $('#gh-token').value = '';
    toast('GitHub token saved.');
  } catch (err) {
    $('#gh-status').textContent = `Couldn't save: ${err.message}`;
  }
});

function sortedAccounts(list) {
  return list.sort((a, b) => PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform)
    || (a.name || '').localeCompare(b.name || ''));
}

function avatar(a, cls = '') {
  return a.avatar
    ? `<img class="${cls}" src="${esc(a.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="ph ${cls}"></span>`;
}

function renderAccountList() {
  const ul = $('#acct-list');
  const accts = sortedAccounts([...state.accounts.values()]);
  if (!accts.length) { ul.innerHTML = '<li class="muted small">No accounts connected yet.</li>'; return; }
  ul.innerHTML = accts.map((a) => `
    <li>
      <div class="acct">
        ${avatar(a)}
        <div>
          <div class="name">${esc(a.name || a.id)}</div>
          <div class="meta"><i class="dot p-${a.platform}"></i>${PLATFORMS[a.platform]?.label || a.platform}${a.handle ? ` · ${esc(a.handle)}` : ''}</div>
          ${a.status === 'error' ? `<div class="err">${esc(a.error || 'Sync error')}</div>` : ''}
        </div>
      </div>
      <label class="switch" title="Show on dashboard">
        <input type="checkbox" data-toggle="${esc(a.id)}" ${a.enabled !== false ? 'checked' : ''} aria-label="Show ${esc(a.name || a.id)} on dashboard">
        <span></span>
      </label>
    </li>`).join('');
}
$('#acct-list').addEventListener('change', async (e) => {
  const id = e.target.dataset.toggle;
  if (!id) return;
  if (DEMO) { state.accounts.get(id).enabled = e.target.checked; renderAll(); return; }
  try {
    await updateDoc(doc(db, 'social_accounts', id), { enabled: e.target.checked });
  } catch (err) {
    e.target.checked = !e.target.checked;
    toast(`Couldn't update: ${err.message}`);
  }
});

/* ================= filters: state <-> URL ================= */

function saveState() {
  const p = new URLSearchParams();
  const f = state.f;
  if (f.range !== DEFAULT_F.range) p.set('r', f.range);
  if (f.range === 'custom') { if (f.from) p.set('from', f.from); if (f.to) p.set('to', f.to); }
  if (f.platforms.length !== 3) p.set('p', f.platforms.join(','));
  if (f.accounts) p.set('a', [...f.accounts].join(','));
  if (!f.compare) p.set('c', '0');
  for (const [k, def] of Object.entries(DEFAULT_V)) if (state.v[k] !== def) p.set(k, state.v[k]);
  const hash = p.toString();
  history.replaceState(null, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
  try { localStorage.setItem('social.filters', hash); } catch { /* storage unavailable */ }
}

function loadState() {
  let raw = location.hash.slice(1);
  if (!raw) { try { raw = localStorage.getItem('social.filters') || ''; } catch { raw = ''; } }
  const p = new URLSearchParams(raw);
  const f = structuredClone(DEFAULT_F);
  if (p.get('r')) f.range = p.get('r');
  f.from = p.get('from') || '';
  f.to = p.get('to') || '';
  if (p.get('p')) f.platforms = p.get('p').split(',').filter((x) => PLATFORMS[x]);
  if (!f.platforms.length) f.platforms = [...PLATFORM_ORDER];
  if (p.get('a')) f.accounts = new Set(p.get('a').split(',').filter(Boolean));
  f.compare = p.get('c') !== '0';
  state.f = f;
  for (const k of Object.keys(DEFAULT_V)) if (p.has(k)) state.v[k] = p.get(k);
}

function syncControls() {
  $('#f-range').value = state.f.range;
  $('#custom-dates').hidden = state.f.range !== 'custom';
  const r = resolveRange();
  $('#f-from').value = state.f.range === 'custom' ? (state.f.from || r.from) : r.from;
  $('#f-to').value = state.f.range === 'custom' ? (state.f.to || r.to) : r.to;
  $$('#f-platforms .chip').forEach((c) => c.setAttribute('aria-pressed', String(state.f.platforms.includes(c.dataset.platform))));
  $('#f-compare').checked = state.f.compare;
  $('#t-metric').value = state.v.tMetric;
  $('#t-split').value = state.v.tSplit;
  $('#t-interval').value = state.v.tInterval;
  $('#b-metric').value = state.v.bMetric;
  $('#acct-table-search').value = state.v.tableSearch;
  $('#p-search').value = state.v.pSearch;
  $('#p-type').value = state.v.pType;
  $('#p-sort').value = state.v.pSort;
  $('#p-min').value = state.v.pMin;
  $('#p-limit').value = state.v.pLimit;
  $$('#posts-view button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === state.v.pView)));
  $('#ci-metric').value = state.v.ciMetric;
  $('#ci-top').value = state.v.ciTop;
  $('#fl-split').value = state.v.flSplit;
  $('#a-metric').value = state.v.aMetric;
  $('#a-interval').value = state.v.aInterval;
  $('#a-post-sort').value = state.v.aSort;
}

function changed() { saveState(); renderAll(); }

$('#f-range').addEventListener('change', (e) => {
  state.f.range = e.target.value;
  if (state.f.range === 'custom' && !state.f.from) {
    const r = resolveRange();
    state.f.from = r.from; state.f.to = r.to;
  }
  syncControls(); changed();
});
$('#f-from').addEventListener('change', (e) => { state.f.range = 'custom'; state.f.from = e.target.value; syncControls(); changed(); });
$('#f-to').addEventListener('change', (e) => { state.f.range = 'custom'; state.f.to = e.target.value; syncControls(); changed(); });
$('#f-platforms').addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  const p = c.dataset.platform;
  const on = state.f.platforms.includes(p);
  if (on && state.f.platforms.length === 1) { toast('Keep at least one platform selected.'); return; }
  state.f.platforms = on ? state.f.platforms.filter((x) => x !== p) : PLATFORM_ORDER.filter((x) => x === p || state.f.platforms.includes(x));
  syncControls(); changed();
});
$('#f-compare').addEventListener('change', (e) => { state.f.compare = e.target.checked; changed(); });

const bindSelect = (id, key) => $(id).addEventListener('change', (e) => { state.v[key] = e.target.value; changed(); });
bindSelect('#t-metric', 'tMetric');
bindSelect('#t-split', 'tSplit');
bindSelect('#t-interval', 'tInterval');
bindSelect('#b-metric', 'bMetric');
bindSelect('#p-type', 'pType');
bindSelect('#p-sort', 'pSort');
bindSelect('#p-min', 'pMin');
bindSelect('#p-limit', 'pLimit');
let searchT;
const bindSearch = (id, key) => $(id).addEventListener('input', (e) => {
  clearTimeout(searchT);
  searchT = setTimeout(() => { state.v[key] = e.target.value; changed(); }, 200);
});
bindSearch('#p-search', 'pSearch');
bindSearch('#acct-table-search', 'tableSearch');
$('#posts-view').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.v.pView = b.dataset.view;
  syncControls(); changed();
});

function resetFilters() {
  state.f = structuredClone(DEFAULT_F);
  state.v = { ...DEFAULT_V, pView: state.v.pView };
  syncControls(); changed();
}
$('#btn-reset').addEventListener('click', resetFilters);
$('#btn-reset-2').addEventListener('click', resetFilters);

$('#btn-filters').addEventListener('click', () => {
  const open = !$('#filterbar').classList.contains('open');
  $('#filterbar').classList.toggle('open', open);
  $('#btn-filters').setAttribute('aria-expanded', String(open));
});

/* ---------- account picker ---------- */

function enabledAccounts() {
  return sortedAccounts([...state.accounts.values()].filter((a) => a.enabled !== false));
}

function toggleAcctPopover(open) {
  $('#acct-popover').hidden = !open;
  $('#btn-accounts').setAttribute('aria-expanded', String(open));
  if (open) { renderAcctOptions(); $('#acct-search').value = ''; filterAcctOptions(''); }
}
$('#btn-accounts').addEventListener('click', () => toggleAcctPopover($('#acct-popover').hidden));
document.addEventListener('click', (e) => {
  if (!$('#acct-popover').hidden && !e.target.closest('.acct-picker')) toggleAcctPopover(false);
});
$('#acct-search').addEventListener('input', (e) => filterAcctOptions(e.target.value));
function filterAcctOptions(q) {
  const s = q.trim().toLowerCase();
  $$('#acct-options .acct-opt').forEach((o) => { o.hidden = s && !o.dataset.search.includes(s); });
}

function renderAcctOptions() {
  const accts = enabledAccounts();
  const sel = state.f.accounts;
  let html = '';
  for (const p of PLATFORM_ORDER) {
    const list = accts.filter((a) => a.platform === p);
    if (!list.length) continue;
    html += `<div class="acct-group">${PLATFORMS[p].label}</div>`;
    html += list.map((a) => `
      <label class="acct-opt" data-search="${esc(`${a.name} ${a.handle || ''}`.toLowerCase())}">
        <input type="checkbox" value="${esc(a.id)}" ${!sel || sel.has(a.id) ? 'checked' : ''}>
        <i class="dot p-${a.platform}"></i><span>${esc(a.name || a.id)}</span>${a.handle ? `<span class="h">${esc(a.handle)}</span>` : ''}
      </label>`).join('');
  }
  $('#acct-options').innerHTML = html || '<p class="muted small">No accounts yet.</p>';
}

function setAccounts(ids) {
  const all = enabledAccounts().map((a) => a.id);
  state.f.accounts = ids.length === all.length || !ids.length ? null : new Set(ids);
  changed();
}
$('#acct-options').addEventListener('change', () => {
  setAccounts($$('#acct-options input:checked').map((i) => i.value));
});
$('[data-acct-all]').addEventListener('click', () => { state.f.accounts = null; renderAcctOptions(); changed(); });
$('[data-acct-none]').addEventListener('click', () => {
  $$('#acct-options input').forEach((i) => { i.checked = false; });
  state.f.accounts = new Set(['__none__']);
  changed();
});

/* ================= metrics ================= */

function visibleAccounts() {
  return enabledAccounts().filter((a) => state.f.platforms.includes(a.platform)
    && (!state.f.accounts || state.f.accounts.has(a.id)));
}

function sumDaily(m, key, from, to) {
  const vals = (m?.daily || []).filter((r) => r.date >= from && r.date <= to && typeof r[key] === 'number').map((r) => r[key]);
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
}

function postsInRange(m, from, to) {
  return (m?.posts || m?.topPosts || []).filter((p) => { const d = postDay(p); return d && d >= from && d <= to; });
}
const postEng = (p) => (p.likes || 0) + (p.comments || 0) + (p.shares || 0) + (p.saves || 0);

/** All numbers for one account over [from, to]. */
function acctMetrics(a, from, to, preset) {
  const m = state.metrics.get(a.id);
  const out = { followers: m?.totals?.followers ?? null };
  for (const key of ['views', 'engagement', 'reach', 'newFollowers', 'watchMinutes']) {
    let v = sumDaily(m, key, from, to);
    if (v == null && preset && m?.periods?.[preset]?.[key] != null) v = m.periods[preset][key];
    out[key] = v;
  }
  // Follower change: platform-reported daily gains combined with our own synced counts.
  { const g = rangeGain(followerData(a), from, to); if (g != null) out.newFollowers = g.v; }
  if (a.platform !== 'youtube') out.watchMinutes = null;
  const posts = postsInRange(m, from, to);
  out.posts = m ? posts.length : null;
  const withViews = posts.filter((p) => typeof p.views === 'number');
  out.avgViews = withViews.length ? withViews.reduce((s, p) => s + p.views, 0) / withViews.length : null;
  // Platforms only publish account totals for a day after it ends. For "today",
  // fall back to what is live: numbers on the posts published today.
  if (from === todayIso() && to === todayIso() && m) {
    if (out.views == null && withViews.length) out.views = withViews.reduce((s, p) => s + p.views, 0);
    if (out.engagement == null && posts.length) out.engagement = posts.reduce((s, p) => s + postEng(p), 0);
  }
  out.engRate = out.views ? (out.engagement ?? 0) / out.views : null;
  out.updated = m?.updatedAt?.toMillis?.() ?? 0;
  out.warnings = m?.warnings || [];
  return out;
}

function totals(accts, from, to, preset) {
  const rows = accts.map((a) => acctMetrics(a, from, to, preset));
  const t = {};
  for (const k of ['followers', 'views', 'engagement', 'reach', 'newFollowers', 'watchMinutes', 'posts']) t[k] = sum(rows.map((r) => r[k]));
  t.engRate = t.views ? (t.engagement ?? 0) / t.views : null;
  return t;
}

/* ================= render ================= */

function renderAll() {
  if (!state.user) return;
  syncControls();
  const route = currentRoute();
  document.body.dataset.route = route.name;
  $$('.tab[data-route]').forEach((t) => t.classList.toggle('active', t.dataset.route === route.name));
  const all = enabledAccounts();
  const accts = visibleAccounts();
  renderFilterSummary(all, accts);
  const note = $('#range-note');
  note.hidden = !['today', 'yesterday'].includes(state.f.range) || !all.length;
  note.textContent = state.f.range === 'today'
    ? 'Today so far: Instagram, Facebook and YouTube only publish full-day account totals the next day, so Views and Engagements here come from the posts published today (live numbers, updated each time you press Sync now).'
    : 'Yesterday: Instagram and Facebook are complete after a sync. YouTube usually adds yesterday\'s numbers 1–2 days later.';
  const acct = route.name === 'account' ? state.accounts.get(route.id) : null;
  $('#tab-account').hidden = !acct;
  if (acct) { $('#tab-account').textContent = acct.name; $('#tab-account').href = `/account/${encodeURIComponent(acct.id)}`; }

  $('#empty-state').hidden = all.length > 0;
  $('#no-match').hidden = !(all.length && !accts.length) || route.name === 'account';
  $('#dashboard').hidden = !(route.name === 'overview' && accts.length);
  $('#page-content').hidden = !(route.name === 'content' && accts.length);
  $('#page-followers').hidden = !(route.name === 'followers' && accts.length);
  $('#page-account').hidden = !(route.name === 'account' && acct);
  if (!all.length) return;
  const r = resolveRange();
  if (route.name === 'account') {
    if (acct) renderAccountPage(acct, r);
    else if (state.accounts.size) navigate('/');
    return;
  }
  if (!accts.length) return;
  if (route.name === 'content') { renderContent(accts, r); return; }
  if (route.name === 'followers') { renderFollowers(accts, r); return; }
  renderKpis(accts, r);
  renderTrend(accts, r);
  renderBreakdown(accts, r);
  renderTable(accts, r);
  renderPosts(accts, r);
}

function renderFilterSummary(all, accts) {
  const r = resolveRange();
  const label = all.length && accts.length !== all.length ? `${accts.length} of ${all.length} accounts` : 'All accounts';
  $('#btn-accounts').textContent = state.f.accounts ? `${state.f.accounts.has('__none__') ? 0 : state.f.accounts.size} selected` : 'All accounts';
  $('#range-summary').textContent = `${r.label} · ${label}`;
  let n = 0;
  if (state.f.range !== DEFAULT_F.range) n++;
  if (state.f.platforms.length !== 3) n++;
  if (state.f.accounts) n++;
  $('#filters-count').hidden = !n;
  $('#filters-count').textContent = n;
}

function deltaHtml(cur, prev, { invert = false, asPoints = false } = {}) {
  // A day still in progress can't be fairly compared with a full previous day.
  if (!state.f.compare || state.f.range === 'today' || cur == null || prev == null) return '';
  if (asPoints) {
    const d = (cur - prev) * 100;
    if (!Number.isFinite(d) || Math.abs(d) < 0.05) return '<span class="delta">±0 pts</span>';
    const up = d > 0;
    return `<span class="delta ${up !== invert ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)} pts</span>`;
  }
  if (!prev) return cur ? '<span class="delta up">▲ new</span>' : '';
  const d = (cur - prev) / Math.abs(prev);
  if (!Number.isFinite(d)) return '';
  if (Math.abs(d) < 0.0005) return '<span class="delta">±0%</span>';
  const up = d > 0;
  return `<span class="delta ${up !== invert ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(Math.abs(d) < 0.1 ? 1 : 0)}%</span>`;
}

function renderKpis(accts, r) {
  const cur = totals(accts, r.from, r.to, r.preset);
  const prev = totals(accts, r.prevFrom, r.prevTo, null);
  const byPlatform = (key) => PLATFORM_ORDER
    .filter((p) => accts.some((a) => a.platform === p))
    .map((p) => [p, totals(accts.filter((a) => a.platform === p), r.from, r.to, r.preset)[key]]);
  const vs = state.f.compare ? ' vs previous period' : '';
  const hasYt = accts.some((a) => a.platform === 'youtube');

  const tiles = [
    {
      label: 'Followers & subscribers', value: fmt(cur.followers),
      sub: cur.newFollowers == null ? `${accts.length} account${accts.length === 1 ? '' : 's'}`
        : `<span class="${cur.newFollowers > 0 ? 'delta up' : ''}">${cur.newFollowers > 0 ? '+' : ''}${fmtFull(cur.newFollowers)}</span> in range`,
      split: byPlatform('followers'),
    },
    { label: 'Views', value: fmt(cur.views), sub: (() => { const d = deltaHtml(cur.views, prev.views); return d ? `${d}<span class="muted">${vs}</span>` : ''; })(), split: byPlatform('views') },
    { label: 'Engagements', value: fmt(cur.engagement), sub: deltaHtml(cur.engagement, prev.engagement), split: byPlatform('engagement') },
    { label: 'Engagement rate', value: pct(cur.engRate), sub: `${deltaHtml(cur.engRate, prev.engRate, { asPoints: true })} <span class="muted">engagements ÷ views</span>` },
    { label: 'Posts published', value: fmt(cur.posts), sub: deltaHtml(cur.posts, prev.posts), split: byPlatform('posts') },
    hasYt
      ? { label: 'YouTube watch time', value: cur.watchMinutes == null ? '—' : `${fmt(cur.watchMinutes / 60)} h`, sub: deltaHtml(cur.watchMinutes, prev.watchMinutes) }
      : { label: 'Reach (Instagram)', value: fmt(cur.reach), sub: deltaHtml(cur.reach, prev.reach) },
  ];
  $('#kpis').innerHTML = tiles.map((t) => `
    <div class="card kpi">
      <div class="kpi-label">${t.label}</div>
      <div class="kpi-value">${t.value === '—' ? '<span class="na">—</span>' : t.value}</div>
      ${t.sub ? `<div class="kpi-sub">${t.sub}</div>` : ''}
      ${t.split && t.split.length > 1 ? `<div class="kpi-split">${t.split.map(([p, v]) => `<span><i class="dot p-${p}"></i>${PLATFORMS[p].label} ${fmt(v)}</span>`).join('')}</div>` : ''}
    </div>`).join('');
}

/* ---------- trend ---------- */

function bucketKey(date, interval) {
  if (interval === 'month') return date.slice(0, 7);
  if (interval === 'week') {
    const d = parseIso(date);
    const dow = (d.getDay() + 6) % 7; // Monday = 0
    d.setDate(d.getDate() - dow);
    return iso(d);
  }
  return date;
}
function bucketLabel(key, interval) {
  if (interval === 'month') return parseIso(`${key}-01`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  if (interval === 'week') return `Wk ${shortDate(key)}`;
  return shortDate(key);
}

function accountSeriesValues(a, metric, from, to) {
  const m = state.metrics.get(a.id);
  const out = new Map();
  if (metric === 'posts') {
    for (const p of postsInRange(m, from, to)) { const d = postDay(p); out.set(d, (out.get(d) || 0) + 1); }
    return { map: out, has: !!m };
  }
  if (metric === 'watchMinutes' && a.platform !== 'youtube') return { map: out, has: false };
  for (const row of m?.daily || []) {
    if (row.date >= from && row.date <= to && typeof row[metric] === 'number') out.set(row.date, row[metric]);
  }
  return { map: out, has: out.size > 0 };
}

function renderTrend(accts, r) {
  const { tMetric: metric, tSplit: split, tInterval: interval } = state.v;
  let to = r.to;
  if (to > todayIso()) to = todayIso();
  // Effective interval: keep the x-axis readable.
  let eff = interval;
  if (eff === 'day' && r.len > 120) eff = 'week';
  if (eff === 'week' && r.len > 730) eff = 'month';
  const days = [];
  for (let d = r.from; d <= to; d = addDays(d, 1)) days.push(d);
  const keys = [...new Set(days.map((d) => bucketKey(d, eff)))];

  const perAcct = accts.map((a) => ({ a, ...accountSeriesValues(a, metric, r.from, to) }));
  const missing = PLATFORM_ORDER.filter((p) => perAcct.some((x) => x.a.platform === p) && !perAcct.some((x) => x.a.platform === p && x.has));

  const bucketize = (list) => {
    const vals = keys.map(() => null);
    for (const x of list) {
      for (const [d, v] of x.map) {
        const i = keys.indexOf(bucketKey(d, eff));
        if (i >= 0) vals[i] = (vals[i] ?? 0) + v;
      }
    }
    if (metric === 'posts') return vals.map((v) => v ?? 0);
    return vals;
  };

  let series = [];
  if (split === 'total') {
    series = [{ label: METRIC_LABEL[metric], color: cssVar('--s1'), data: bucketize(perAcct.filter((x) => x.has)) }];
  } else if (split === 'platform') {
    series = PLATFORM_ORDER.filter((p) => perAcct.some((x) => x.a.platform === p && x.has))
      .map((p) => ({ label: PLATFORMS[p].label, color: cssVar(PLATFORMS[p].color), data: bucketize(perAcct.filter((x) => x.a.platform === p)) }));
  } else {
    const withData = perAcct.filter((x) => x.has);
    let shown = withData;
    let other = [];
    if (withData.length > 8) {
      const ranked = [...withData].sort((x, y) => sum([...y.map.values()]) - sum([...x.map.values()]));
      shown = ranked.slice(0, 7);
      other = ranked.slice(7);
    }
    // Colors follow the account's stable position, not its rank.
    shown = withData.filter((x) => shown.includes(x));
    series = shown.map((x, i) => ({ label: x.a.name, sub: PLATFORMS[x.a.platform].label, color: cssVar(`--s${i + 1}`), data: bucketize([x]) }));
    if (other.length) series.push({ label: `Other (${other.length})`, color: cssVar('--s-other'), data: bucketize(other) });
  }
  if (metric === 'watchMinutes') series.forEach((s) => { s.data = s.data.map((v) => (v == null ? null : v / 60)); });

  $('#trend-title').textContent = `${METRIC_LABEL[metric]}${eff === 'day' ? ' per day' : eff === 'week' ? ' per week' : ' per month'}`;
  const notes = [];
  if (missing.length) notes.push(`${missing.map((p) => PLATFORMS[p].label).join(' and ')} ${missing.length > 1 ? "don't" : "doesn't"} report ${METRIC_LABEL[metric].toLowerCase()} per day.`);
  if (metric === 'reach') notes.push('Reach is summed per day, so the same person can count more than once.');
  if (metric === 'newFollowers') notes.push('Instagram only reports daily new followers for accounts with 100+ followers.');
  if (eff !== interval) notes.push(`Switched to ${eff === 'week' ? 'weekly' : 'monthly'} because the range is long.`);
  $('#note-trend').textContent = notes.join(' ');
  $('#legend-trend').innerHTML = series.length > 1
    ? series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}${s.sub ? ` <span class="na">· ${s.sub}</span>` : ''}</span>`).join('')
    : '';

  const labels = keys.map((k) => bucketLabel(k, eff));
  renderTable2('trend', ['Period', ...series.map((s) => s.label)], keys.map((k, i) => [labels[i], ...series.map((s) => s.data[i])]).reverse(), metric === 'watchMinutes' ? (v) => (v == null ? '—' : v.toFixed(1)) : fmtFull);

  drawChart('trend', $('#chart-trend'), {
    type: metric === 'posts' || eff !== 'day' ? 'bar' : 'line',
    data: {
      labels,
      datasets: series.map((s) => ({
        label: s.label,
        data: s.data,
        borderColor: s.color,
        backgroundColor: s.color,
        borderWidth: metric === 'posts' || eff !== 'day' ? 0 : 2,
        borderRadius: 4,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: cssVar('--surface-1'),
        tension: 0.25,
        spanGaps: true,
        maxBarThickness: 28,
      })),
    },
    options: baseOptions({ stacked: metric === 'posts' || eff !== 'day', fmtTick: (v) => compact.format(v), unit: metric === 'watchMinutes' ? ' h' : '' }),
  });
}

/* ---------- breakdown ---------- */

function renderBreakdown(accts, r) {
  const key = state.v.bMetric;
  const rows = accts.map((a) => ({ a, v: acctMetrics(a, r.from, r.to, r.preset)[key] }))
    .sort((x, y) => (y.v ?? -Infinity) - (x.v ?? -Infinity));
  const wrap = $('#breakdown-wrap');
  wrap.style.height = `${Math.max(160, rows.length * 34 + 40)}px`;
  const present = PLATFORM_ORDER.filter((p) => rows.some((x) => x.a.platform === p));
  $('#legend-breakdown').innerHTML = present.length > 1
    ? present.map((p) => `<span><i style="background:var(${PLATFORMS[p].color})"></i>${PLATFORMS[p].label}</span>`).join('')
    : '';
  const scale = key === 'engRate' ? 100 : key === 'watchMinutes' ? 1 / 60 : 1;
  drawChart('breakdown', $('#chart-breakdown'), {
    type: 'bar',
    data: {
      labels: rows.map((x) => `${x.a.name} · ${{ instagram: 'IG', facebook: 'FB', youtube: 'YT' }[x.a.platform]}`),
      datasets: [{
        data: rows.map((x) => (x.v == null ? null : x.v * scale)),
        backgroundColor: rows.map((x) => cssVar(PLATFORMS[x.a.platform].color)),
        borderRadius: 4,
        borderSkipped: 'start',
        maxBarThickness: 22,
      }],
    },
    options: (() => {
      const o = baseOptions({
        horizontal: true,
        fmtTick: (v) => (key === 'engRate' ? `${v}%` : compact.format(v)),
        tooltipLabel: (ctx) => {
          const x = rows[ctx.dataIndex];
          return ` ${PLATFORMS[x.a.platform].label} · ${fmtMetric(key, x.v)}`;
        },
      });
      o.onClick = (evt, els) => { if (els?.length) navigate(`/account/${encodeURIComponent(rows[els[0].index].a.id)}`); };
      o.onHover = (evt, els) => { evt.native.target.style.cursor = els?.length ? 'pointer' : 'default'; };
      return o;
    })(),
  });
}

/* ---------- charts ---------- */

function baseOptions({ stacked = false, horizontal = false, fmtTick, unit = '', tooltipLabel } = {}) {
  const grid = cssVar('--grid');
  const muted = cssVar('--text-muted');
  const valueAxis = {
    beginAtZero: true,
    stacked,
    grid: { color: grid },
    border: { display: false },
    ticks: { color: muted, maxTicksLimit: 5, font: { size: 11 }, callback: fmtTick },
  };
  const catAxis = {
    stacked,
    grid: { display: false },
    border: { color: cssVar('--axis') },
    ticks: { color: horizontal ? cssVar('--text-secondary') : muted, maxTicksLimit: horizontal ? undefined : 7, maxRotation: 0, autoSkip: !horizontal, font: { size: 11 } },
  };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    indexAxis: horizontal ? 'y' : 'x',
    interaction: horizontal ? { mode: 'nearest', axis: 'y', intersect: false } : { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: cssVar('--text-primary'),
        titleColor: cssVar('--surface-1'),
        bodyColor: cssVar('--surface-1'),
        padding: 10,
        boxWidth: 8,
        boxHeight: 8,
        usePointStyle: true,
        callbacks: {
          label: tooltipLabel || ((ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y == null ? '—' : `${(Math.round(ctx.parsed.y * 10) / 10).toLocaleString()}${unit}`}`),
        },
      },
    },
    scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
  };
}

// Vertical hairline at the hovered point (line charts only).
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    if (chart.config.type !== 'line') return;
    const a = chart.tooltip?.getActiveElements?.();
    if (!a?.length) return;
    const x = a[0].element.x;
    const { top, bottom } = chart.chartArea;
    const ctx = chart.ctx;
    ctx.save();
    ctx.strokeStyle = cssVar('--axis');
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
    ctx.restore();
  },
};

function drawChart(key, canvas, config) {
  if (!window.Chart) { setTimeout(() => drawChart(key, canvas, config), 200); return; }
  state.charts[key]?.destroy();
  state.charts[key] = new window.Chart(canvas, { ...config, plugins: [crosshair] });
}

function renderTable2(key, head, rows, f) {
  $(`#table-${key}`).innerHTML = `<table class="data"><thead><tr>${head.map((h, i) => `<th class="${i ? '' : 'left'}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i ? '' : 'left'}">${i ? f(c) : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-table-toggle]');
  if (!b) return;
  const key = b.dataset.tableToggle;
  const t = $(`#table-${key}`);
  t.hidden = !t.hidden;
  $(`#chart-${key}`).parentElement.hidden = !t.hidden;
  b.textContent = t.hidden ? 'Table' : 'Chart';
});

/* ---------- accounts table ---------- */

function accountRows(accts, r) {
  return accts.map((a) => {
    const cur = acctMetrics(a, r.from, r.to, r.preset);
    const prev = acctMetrics(a, r.prevFrom, r.prevTo, null);
    return {
      a, ...cur,
      name: (a.name || '').toLowerCase(),
      viewsDelta: cur.views != null && prev.views ? (cur.views - prev.views) / prev.views : null,
    };
  });
}

function renderTable(accts, r) {
  const q = state.v.tableSearch.trim().toLowerCase();
  const rows = accountRows(accts, r).filter((x) => !q || `${x.a.name} ${x.a.handle || ''}`.toLowerCase().includes(q));
  const key = state.v.sortKey;
  const dir = state.v.sortDir;
  rows.sort((x, y) => {
    const a = x[key]; const b = y[key];
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    const c = typeof a === 'string' ? a.localeCompare(b) : a - b;
    return dir === 'asc' ? c : -c;
  });
  $$('#accounts-table th').forEach((th) => {
    if (th.dataset.sort === key) th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  });
  $('#accounts-count').textContent = `· ${rows.length}`;
  const num = (v, f = fmtFull) => (v == null ? '<span class="na">—</span>' : f(v));
  $('#accounts-table tbody').innerHTML = rows.map((x) => `
    <tr>
      <td class="left sticky-col">
        <div class="acct">
          ${avatar(x.a)}
          <div>
            <div class="name"><a href="/account/${encodeURIComponent(x.a.id)}" data-nav class="acct-link">${esc(x.a.name || x.a.id)}</a>${x.a.url ? ` <a href="${esc(x.a.url)}" target="_blank" rel="noopener" class="ext" title="Open on ${PLATFORMS[x.a.platform]?.label}">↗</a>` : ''}
              ${x.a.status === 'error' || x.warnings.length ? `<span class="warn-dot" title="${esc([x.a.error, ...x.warnings].filter(Boolean).join('\n'))}">!</span>` : ''}</div>
            <div class="meta"><i class="dot p-${x.a.platform}"></i>${PLATFORMS[x.a.platform]?.label || ''}${x.a.handle ? ` · ${esc(x.a.handle)}` : ''}</div>
          </div>
        </div>
      </td>
      <td>${num(x.followers)}</td>
      <td>${num(x.newFollowers, (v) => `${v > 0 ? '+' : ''}${fmtFull(v)}`)}</td>
      <td>${num(x.views)}</td>
      <td>${x.viewsDelta == null ? '<span class="na">—</span>' : `<span class="delta ${x.viewsDelta >= 0 ? 'up' : 'down'}">${x.viewsDelta >= 0 ? '▲' : '▼'} ${Math.abs(x.viewsDelta * 100).toFixed(0)}%</span>`}</td>
      <td>${num(x.reach)}</td>
      <td>${num(x.engagement)}</td>
      <td>${num(x.engRate, (v) => pct(v))}</td>
      <td>${num(x.posts)}</td>
      <td>${num(x.avgViews)}</td>
      <td>${num(x.watchMinutes, (v) => fmtFull(v / 60))}</td>
      <td class="left muted">${x.updated ? timeAgo(x.updated) : '—'}</td>
    </tr>`).join('') || '<tr><td class="left muted" colspan="12">No accounts match the search.</td></tr>';
}

$('#accounts-table thead').addEventListener('click', (e) => {
  const th = e.target.closest('th[data-sort]');
  if (!th) return;
  const key = th.dataset.sort;
  if (state.v.sortKey === key) state.v.sortDir = state.v.sortDir === 'asc' ? 'desc' : 'asc';
  else { state.v.sortKey = key; state.v.sortDir = key === 'name' ? 'asc' : 'desc'; }
  changed();
});

/* ---------- posts ---------- */

function filteredPosts(accts, r) {
  const q = state.v.pSearch.trim().toLowerCase();
  const type = state.v.pType;
  const min = Number(state.v.pMin) || 0;
  const list = [];
  for (const a of accts) {
    for (const p of postsInRange(state.metrics.get(a.id), r.from, r.to)) {
      if (type !== 'all' && !(type === 'text' ? ['text', 'link'].includes(p.type) : p.type === type)) continue;
      if (q && !(p.title || '').toLowerCase().includes(q)) continue;
      if (min && !(p.views >= min)) continue;
      const engagement = postEng(p);
      list.push({ ...p, a, engagement, engRate: p.views ? engagement / p.views : null });
    }
  }
  const sorters = {
    recent: (x, y) => String(y.date).localeCompare(String(x.date)),
    oldest: (x, y) => String(x.date).localeCompare(String(y.date)),
  };
  const s = state.v.pSort;
  list.sort(sorters[s] || ((x, y) => (y[s] ?? -1) - (x[s] ?? -1)));
  return list;
}

function renderPosts(accts, r) {
  const all = filteredPosts(accts, r);
  const limit = Number(state.v.pLimit) || 24;
  const list = all.slice(0, limit);
  const views = sum(all.map((p) => p.views));
  const eng = sum(all.map((p) => p.engagement));
  const byType = {};
  for (const p of all) byType[p.type] = (byType[p.type] || 0) + 1;
  $('#posts-count').textContent = `· ${all.length}`;
  $('#posts-summary').innerHTML = all.length ? [
    `<span><b>${fmtFull(all.length)}</b> posts</span>`,
    `<span><b>${fmt(views)}</b> views</span>`,
    `<span><b>${fmt(eng)}</b> engagements</span>`,
    `<span><b>${views ? pct(eng / views) : '—'}</b> avg eng. rate</span>`,
    `<span>${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${TYPE_LABEL[t] || t} ${n}`).join(' · ')}</span>`,
    all.length > limit ? `<span class="na">showing ${limit}</span>` : '',
  ].join('') : '';

  const grid = state.v.pView === 'grid';
  $('#posts').hidden = !grid;
  $('#posts-table-wrap').hidden = grid;
  const stat = (label, v, f = fmt) => `<span><b>${v == null ? '—' : f(v)}</b>${label}</span>`;
  if (grid) {
    $('#posts').innerHTML = list.length ? list.map((p) => `
      <a class="post" href="${esc(p.url || p.a.url || '#')}" target="_blank" rel="noopener">
        ${p.thumb ? `<img class="post-thumb" src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="post-thumb"></div>'}
        <div class="post-body">
          <div class="post-acct"><i class="dot p-${p.a.platform}"></i>${esc(p.a.name || '')}</div>
          <div class="post-type">${TYPE_LABEL[p.type] || ''}${p.date ? ` · ${new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}</div>
          <div class="post-title">${esc(p.title || '(no caption)')}</div>
          <div class="post-grid-stats">
            ${stat('views', p.views)}${stat('likes', p.likes)}${stat('comments', p.comments)}
            ${stat('shares', p.shares)}${stat('saves', p.saves)}${stat('eng. rate', p.engRate, (v) => pct(v))}
          </div>
        </div>
      </a>`).join('') : `<p class="muted small">No posts match these filters.</p>`;
  } else {
    const n = (v, f = fmtFull) => (v == null ? '<span class="na">—</span>' : f(v));
    $('#posts-table tbody').innerHTML = list.map((p) => `
      <tr>
        <td class="left sticky-col"><div class="post-cell">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="ph"></span>'}<a href="${esc(p.url || '#')}" target="_blank" rel="noopener">${esc(p.title || '(no caption)')}</a></div></td>
        <td class="left"><span class="meta"><i class="dot p-${p.a.platform}"></i> ${esc(p.a.name)}</span></td>
        <td class="left">${TYPE_LABEL[p.type] || ''}</td>
        <td class="left">${p.date ? new Date(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }) : ''}</td>
        <td>${n(p.views)}</td><td>${n(p.reach)}</td><td>${n(p.likes)}</td><td>${n(p.comments)}</td>
        <td>${n(p.shares)}</td><td>${n(p.saves)}</td><td>${n(p.engagement)}</td><td>${n(p.engRate, (v) => pct(v))}</td>
      </tr>`).join('') || '<tr><td class="left muted" colspan="12">No posts match these filters.</td></tr>';
  }
}

/* ---------- CSV export ---------- */

function downloadCsv(name, rows) {
  const csv = rows.map((r) => r.map((c) => {
    const s = c == null ? '' : String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('#btn-export-accounts').addEventListener('click', () => {
  const r = resolveRange();
  const rows = accountRows(visibleAccounts(), r);
  downloadCsv(`accounts_${r.from}_${r.to}.csv`, [
    ['Account', 'Platform', 'Handle', 'Followers', 'New followers', 'Views', 'Views change %', 'Reach', 'Engagements', 'Engagement rate %', 'Posts', 'Avg views per post', 'Watch hours'],
    ...rows.map((x) => [x.a.name, PLATFORMS[x.a.platform].label, x.a.handle || '', x.followers, x.newFollowers, x.views,
      x.viewsDelta == null ? '' : (x.viewsDelta * 100).toFixed(1), x.reach, x.engagement, x.engRate == null ? '' : (x.engRate * 100).toFixed(2),
      x.posts, x.avgViews == null ? '' : Math.round(x.avgViews), x.watchMinutes == null ? '' : (x.watchMinutes / 60).toFixed(1)]),
  ]);
});
$('#btn-export-posts').addEventListener('click', () => {
  const r = resolveRange();
  const list = filteredPosts(visibleAccounts(), r);
  downloadCsv(`posts_${r.from}_${r.to}.csv`, [
    ['Date', 'Account', 'Platform', 'Type', 'Caption / title', 'URL', 'Views', 'Reach', 'Likes', 'Comments', 'Shares', 'Saves', 'Engagements', 'Engagement rate %'],
    ...list.map((p) => [p.date, p.a.name, PLATFORMS[p.a.platform].label, TYPE_LABEL[p.type] || p.type, p.title, p.url, p.views, p.reach, p.likes, p.comments,
      p.shares, p.saves, p.engagement, p.engRate == null ? '' : (p.engRate * 100).toFixed(2)]),
  ]);
});

/* ================= routing ================= */

function currentRoute() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/content') return { name: 'content' };
  if (path === '/followers') return { name: 'followers' };
  const m = path.match(/^\/account\/(.+)$/);
  if (m) return { name: 'account', id: decodeURIComponent(m[1]) };
  return { name: 'overview' };
}
function navigate(path) {
  history.pushState(null, '', `${path}${location.search.includes('demo') ? location.search : ''}${location.hash}`);
  window.scrollTo(0, 0);
  renderAll();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-route], a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
});
window.addEventListener('popstate', () => renderAll());

/* ================= shared post helpers ================= */

function postsFor(accts, from, to) {
  const out = [];
  for (const a of accts) {
    for (const p of postsInRange(state.metrics.get(a.id), from, to)) if (p.type !== 'story') out.push({ ...p, a });
  }
  return out;
}

const METRIC_WORD = { views: 'views', engRate: 'engagement rate', engagement: 'engagements', shares: 'shares', saves: 'saves', comments: 'comments' };

function valFmt(v, metric, normalized) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (normalized) return `${v.toFixed(1)}×`;
  if (metric === 'engRate') return pct(v);
  return fmt(v);
}

/** Single-series bar chart of grouped medians; bars from <3 posts are faded. */
function groupBars(key, canvas, groups, labels, { metric, normalized, color = cssVar('--s1') } = {}) {
  const faded = `${color}55`;
  drawChart(key, canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: groups.map((g) => g.med),
        backgroundColor: groups.map((g) => (g.n >= 3 ? color : faded)),
        borderRadius: 4,
        borderSkipped: 'start',
        maxBarThickness: 36,
      }],
    },
    options: baseOptions({
      fmtTick: (v) => (normalized ? `${v}×` : metric === 'engRate' ? `${Math.round(v * 100)}%` : compact.format(v)),
      tooltipLabel: (ctx) => {
        const g = groups[ctx.dataIndex];
        return ` ${valFmt(g.med, metric, normalized)} typical · ${g.n} post${g.n === 1 ? '' : 's'}`;
      },
    }),
  });
}

const RAMP = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#2a78d6', '#1c5cab', '#104281'];

function heatmapHtml(an) {
  const cells = new Map(an.heat.map((g) => [g.key, g]));
  const head = `<tr><th></th>${IN.BLOCKS.map((b) => `<th title="${b.label}">${b.short}</th>`).join('')}</tr>`;
  const rows = IN.DAYS.map((d, di) => `<tr><th>${d}</th>${IN.BLOCKS.map((b, bi) => {
    const g = cells.get(`${di}-${bi}`);
    if (!g || g.lift == null) return '<td class="empty">·</td>';
    const step = Math.max(0, Math.min(6, Math.round(((g.lift - 0.4) / 1.8) * 6)));
    return `<td style="background:${RAMP[step]};color:${step >= 3 ? '#fff' : '#0b0b0b'}" title="${IN.DAYS_LONG[di]} ${b.label}: ${g.lift.toFixed(2)}× typical, ${g.n} post${g.n === 1 ? '' : 's'}">${g.lift.toFixed(1)}×<small>${g.n}</small></td>`;
  }).join('')}</tr>`).join('');
  return `<table class="heatmap"><thead>${head}</thead><tbody>${rows}</tbody></table>
    <div class="heat-legend"><span>worse</span>${RAMP.map((c) => `<i style="background:${c}"></i>`).join('')}<span>better</span><span class="na">· small number = posts</span></div>`;
}

function postRowHtml(x, metric, normalized) {
  const p = x.p || x;
  const raw = x.raw ?? x.v ?? IN.metricOf(p, metric);
  return `
    <a class="rank-item" href="${esc(p.url || '#')}" target="_blank" rel="noopener">
      ${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="ph"></span>'}
      <div class="rank-body">
        <div class="post-acct"><i class="dot p-${p.a.platform}"></i>${esc(p.a.name)} · ${TYPE_LABEL[p.type] || ''} · ${p.date ? new Date(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}</div>
        <div class="rank-title">${esc(p.title || '(no caption)')}</div>
        <div class="post-stats"><span><b>${fmt(p.views)}</b> views</span><span><b>${fmt(IN.engagementOf(p))}</b> eng.</span><span><b>${p.views ? pct(IN.engagementOf(p) / p.views) : '—'}</b> rate</span></div>
      </div>
      <div class="rank-score">${normalized && x.v != null ? `<b>${x.v.toFixed(1)}×</b><span>typical</span>` : `<b>${valFmt(raw, metric, false)}</b><span>${METRIC_WORD[metric] || ''}</span>`}</div>
    </a>`;
}

/* ================= content page ================= */

const RANK_WORD = { views: 'views', likes: 'likes', comments: 'comments', shares: 'shares', saves: 'saves', engagement: 'engagements', engRate: 'engagement rate' };
const WINDOWS = ['12–3 AM', '3–6 AM', '6–9 AM', '9 AM–12 PM', '12–3 PM', '3–6 PM', '6–9 PM', '9 PM–12 AM'];
const WINDOW_SHORT = ['12–3a', '3–6a', '6–9a', '9–12p', '12–3p', '3–6p', '6–9p', '9–12a'];

const valueOf = (p, m) => IN.metricOf(p, m);
const fmtVal = (v, m) => (v == null || !Number.isFinite(v) ? '—' : m === 'engRate' ? pct(v) : fmtFull(v));
const mean = (arr) => { const n = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null; };
const postWhen = (p) => { const d = new Date(p.date); return Number.isNaN(d.getTime()) ? null : d; };
const dayIdx = (d) => (d.getDay() + 6) % 7;
const fmtWhen = (p) => {
  const d = postWhen(p);
  return d ? d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
};
const fmtDuration = (s) => (s == null ? '—' : s < 60 ? `${Math.round(s)} sec` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} sec`);

/** Ranked posts by metric; posts missing the metric drop out. */
function rankPosts(posts, metric) {
  return posts
    .map((p) => ({ p, v: valueOf(p, metric) }))
    .filter((x) => typeof x.v === 'number' && Number.isFinite(x.v))
    .sort((a, b) => b.v - a.v);
}

function leaderboardHtml(ranked, metric, n) {
  if (!ranked.length) return '<p class="muted small">No posts with this number in the selected range.</p>';
  const stat = (key, label, v, f = fmtFull) => `<span class="${key === metric ? 'hl' : ''}"><b>${v == null ? '—' : f(v)}</b> ${label}</span>`;
  return ranked.slice(0, n).map((x, i) => {
    const p = x.p;
    const eng = IN.engagementOf(p);
    return `
      <a class="lb-item" href="${esc(p.url || '#')}" target="_blank" rel="noopener">
        <div class="lb-rank">${i + 1}</div>
        ${p.thumb ? `<img class="lb-thumb" src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="lb-thumb ph"></div>'}
        <div class="lb-body">
          <div class="lb-title">${esc(p.title || '(no caption)')}</div>
          <div class="lb-meta"><i class="dot p-${p.a.platform}"></i>${esc(p.a.name)} · ${TYPE_LABEL[p.type] || ''}${p.duration ? ` · ${fmtDuration(p.duration)}` : ''} · ${fmtWhen(p)}</div>
          <div class="lb-stats">
            ${stat('views', 'views', p.views)}${stat('likes', 'likes', p.likes)}${stat('comments', 'comments', p.comments)}
            ${p.shares != null ? stat('shares', 'shares', p.shares) : ''}${p.saves != null ? stat('saves', 'saves', p.saves) : ''}
            ${stat('engRate', 'eng. rate', p.views ? eng / p.views : null, (v) => pct(v))}
          </div>
        </div>
      </a>`;
  }).join('');
}

/** Plain-language traits for a group of posts. */
function traits(posts) {
  const n = posts.length;
  const mode = (keyFn) => {
    const c = new Map();
    for (const p of posts) { const k = keyFn(p); if (k != null) c.set(k, (c.get(k) || 0) + 1); }
    const [k, cnt] = [...c].sort((a, b) => b[1] - a[1])[0] || [];
    return k == null ? null : { k, cnt };
  };
  const views = posts.map((p) => p.views);
  const fmtMode = (m, label) => (m ? `${label(m.k)} <span class="na">· ${m.cnt} of ${n}</span>` : '—');
  const durs = posts.map((p) => p.duration).filter((d) => typeof d === 'number');
  const caps = posts.map((p) => IN.captionOf(p).replace(/#[\p{L}\p{N}_]+/gu, '').trim().length);
  const tagLists = posts.map((p) => IN.hashtagsOf(IN.captionOf(p)));
  const tagCount = new Map();
  for (const t of tagLists.flat()) tagCount.set(t, (tagCount.get(t) || 0) + 1);
  const topTags = [...tagCount].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const withViews = posts.filter((p) => p.views);
  return {
    posts: fmtFull(n),
    avgViews: fmtFull(mean(views)),
    avgLikes: fmtFull(mean(posts.map((p) => p.likes))),
    avgComments: fmtFull(mean(posts.map((p) => p.comments))),
    engRate: withViews.length ? pct(withViews.reduce((s, p) => s + IN.engagementOf(p), 0) / withViews.reduce((s, p) => s + p.views, 0)) : '—',
    format: fmtMode(mode((p) => p.type), (k) => TYPE_LABEL[k] || k),
    platform: fmtMode(mode((p) => p.a.platform), (k) => PLATFORMS[k].label),
    day: fmtMode(mode((p) => { const d = postWhen(p); return d ? dayIdx(d) : null; }), (k) => IN.DAYS_LONG[k]),
    time: fmtMode(mode((p) => { const d = postWhen(p); return d ? Math.floor(d.getHours() / 3) : null; }), (k) => WINDOWS[k]),
    length: durs.length ? `${fmtDuration(mean(durs))} <span class="na">· ${durs.length} videos</span>` : '—',
    caption: n ? `${fmtFull(mean(caps))} characters` : '—',
    hashtags: n ? `${(mean(tagLists.map((t) => t.length)) ?? 0).toFixed(1)} per post` : '—',
    topTags: topTags.length ? topTags.map(([t, c]) => `${esc(t)} <span class="na">(${c})</span>`).join(' ') : '—',
  };
}

const TRAIT_ROWS = [
  ['posts', 'Posts'], ['avgViews', 'Average views'], ['avgLikes', 'Average likes'], ['avgComments', 'Average comments'],
  ['engRate', 'Engagement rate'], ['format', 'Most common format'], ['platform', 'Most common platform'],
  ['day', 'Most common day'], ['time', 'Most common posting time'], ['length', 'Average video length'],
  ['caption', 'Average caption length'], ['hashtags', 'Hashtags'], ['topTags', 'Most used hashtags'],
];

/** cols: [{ label, dot?, posts }] */
function compareTableHtml(cols, { hidePlatform = false } = {}) {
  const t = cols.map((c) => traits(c.posts));
  const rows = TRAIT_ROWS.filter(([k]) => !(hidePlatform && k === 'platform'))
    .filter(([k]) => t.some((x) => x[k] !== '—'));
  return `<thead><tr><th class="left"></th>${cols.map((c) => `<th class="left">${c.dot ? `<i class="dot" style="background:${c.dot}"></i> ` : ''}${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([k, label]) => `<tr><td class="left trait">${label}</td>${t.map((x) => `<td class="left">${x[k]}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

function formatScorecardHtml(posts) {
  const byType = new Map();
  for (const p of posts) { const k = p.type || 'other'; if (!byType.has(k)) byType.set(k, []); byType.get(k).push(p); }
  const rows = [...byType].map(([k, list]) => {
    const withViews = list.filter((p) => p.views);
    const best = [...list].sort((a, b) => (b.views ?? -1) - (a.views ?? -1))[0];
    return {
      k, n: list.length,
      views: mean(list.map((p) => p.views)),
      likes: mean(list.map((p) => p.likes)),
      comments: mean(list.map((p) => p.comments)),
      rate: withViews.length ? withViews.reduce((s, p) => s + IN.engagementOf(p), 0) / withViews.reduce((s, p) => s + p.views, 0) : null,
      best,
    };
  }).sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
  if (!rows.length) return '<tbody><tr><td class="left muted">No posts in this range.</td></tr></tbody>';
  const topViews = rows[0].views;
  return `<thead><tr><th class="left sticky-col">Format</th><th>Posts</th><th>Avg views</th><th>Avg likes</th><th>Avg comments</th><th>Eng. rate</th><th class="left">Best post</th></tr></thead>
    <tbody>${rows.map((r) => `
      <tr>
        <td class="left sticky-col"><b>${TYPE_LABEL[r.k] || r.k}</b></td>
        <td>${fmtFull(r.n)}</td>
        <td>${r.views == null ? '—' : `<span class="bar-cell"><i style="width:${topViews ? Math.max(4, (r.views / topViews) * 100) : 0}%"></i>${fmtFull(r.views)}</span>`}</td>
        <td>${fmtFull(r.likes)}</td>
        <td>${fmtFull(r.comments)}</td>
        <td>${r.rate == null ? '—' : pct(r.rate)}</td>
        <td class="left">${r.best ? `<a class="best-link" href="${esc(r.best.url || '#')}" target="_blank" rel="noopener">${esc((r.best.title || '(no caption)').slice(0, 48))}</a> <span class="na">· ${fmt(r.best.views)} views</span>` : '—'}</td>
      </tr>`).join('')}</tbody>`;
}

/** Bar chart of average metric per bucket; best bar highlighted, small samples faded. */
function avgBars(key, canvas, posts, metric, bucketFn, labels) {
  const groups = labels.map(() => []);
  for (const p of posts) {
    const b = bucketFn(p);
    const v = valueOf(p, metric);
    if (b != null && typeof v === 'number' && Number.isFinite(v)) groups[b].push(v);
  }
  const avgs = groups.map((g) => mean(g));
  const n = groups.map((g) => g.length);
  let best = -1;
  avgs.forEach((v, i) => { if (v != null && n[i] >= 3 && (best < 0 || v > avgs[best])) best = i; });
  const strong = cssVar('--s1');
  const soft = '#9ec5f4';
  drawChart(key, canvas, {
    type: 'bar',
    data: {
      labels: labels.map((l, i) => (n[i] ? [l, `${n[i]} post${n[i] === 1 ? '' : 's'}`] : [l, ''])),
      datasets: [{
        data: avgs,
        backgroundColor: avgs.map((_, i) => (i === best ? strong : n[i] >= 3 ? soft : `${soft}66`)),
        borderRadius: 4,
        borderSkipped: 'start',
        maxBarThickness: 40,
      }],
    },
    options: baseOptions({
      fmtTick: (v) => (metric === 'engRate' ? `${Math.round(v * 100)}%` : compact.format(v)),
      tooltipLabel: (ctx) => ` average ${fmtVal(avgs[ctx.dataIndex], metric)} ${metric === 'engRate' ? '' : RANK_WORD[metric]} · ${n[ctx.dataIndex]} posts`,
    }),
  });
  return { best, avgs, n };
}

function renderContent(accts, r) {
  const metric = state.v.ciMetric;
  const topN = Number(state.v.ciTop) || 10;
  const posts = postsFor(accts, r.from, r.to);
  const ranked = rankPosts(posts, metric);
  const word = RANK_WORD[metric];
  const plats = [...new Set(accts.map((a) => a.platform))].map((p) => PLATFORMS[p].label);
  $('#ci-scope').textContent = `${fmtFull(posts.length)} posts from ${accts.length} account${accts.length === 1 ? '' : 's'} (${plats.join(', ')}) · ${r.label}`;

  // 1. Leaderboard
  $('#ci-lb-title').textContent = `Top ${Math.min(topN, ranked.length) || ''} posts by ${word}`.replace('Top  ', 'Top ');
  $('#ci-leaderboard').innerHTML = leaderboardHtml(ranked, metric, topN);

  // 2. Top vs the rest
  const k = Math.min(topN, Math.max(1, Math.round(ranked.length / 2)));
  const top = ranked.slice(0, k).map((x) => x.p);
  const rest = ranked.slice(k).map((x) => x.p);
  $('#ci-cmp-title').textContent = `What your top ${k} posts have in common`;
  $('#ci-compare').innerHTML = ranked.length
    ? compareTableHtml([{ label: `Top ${k} by ${word}`, dot: cssVar('--s1'), posts: top }, { label: 'All other posts', posts: rest }])
    : '<tbody><tr><td class="left muted">No posts in this range.</td></tr></tbody>';
  $('#ci-cmp-note').textContent = ranked.length < 8 ? 'Few posts in this range, so these patterns are rough. Widen the date range for a clearer picture.' : '';

  // 3. Format scorecard
  $('#ci-formats').innerHTML = formatScorecardHtml(posts);

  // 4. Posting time & day
  const label = metric === 'engRate' ? 'engagement rate' : word;
  $('#ci-hour-title').textContent = `Average ${label} by posting time`;
  $('#ci-day-title').textContent = `Average ${label} by day`;
  const h = avgBars('ci-hour', $('#chart-ci-hour'), posts, metric, (p) => { const d = postWhen(p); return d ? Math.floor(d.getHours() / 3) : null; }, WINDOW_SHORT);
  const d = avgBars('ci-day', $('#chart-ci-day'), posts, metric, (p) => { const x = postWhen(p); return x ? dayIdx(x) : null; }, IN.DAYS);
  $('#note-ci-hour').innerHTML = h.best >= 0 ? `Best: <b>${WINDOWS[h.best]}</b>, averaging ${fmtVal(h.avgs[h.best], metric)} ${metric === 'engRate' ? '' : word} over ${h.n[h.best]} posts. Faded bars have fewer than 3 posts.` : 'Not enough posts yet to pick a best time.';
  $('#note-ci-day').innerHTML = d.best >= 0 ? `Best: <b>${IN.DAYS_LONG[d.best]}</b>, averaging ${fmtVal(d.avgs[d.best], metric)} ${metric === 'engRate' ? '' : word} over ${d.n[d.best]} posts.` : 'Not enough posts yet to pick a best day.';
}

$('#ci-metric').addEventListener('change', (e) => { state.v.ciMetric = e.target.value; changed(); });
$('#ci-top').addEventListener('change', (e) => { state.v.ciTop = e.target.value; changed(); });

/* ================= followers ================= */

/**
 * Per-account follower timeline (India-time dates).
 *  snaps: follower count saved by each day's last sync, oldest first
 *  api:   date -> followers gained that day, as reported by the platform
 *         (YouTube; Instagram/Facebook only for larger accounts)
 *  levels: date -> count at end of day (snapshots + rebuilt from api gains before tracking began)
 */
const _fdCache = new WeakMap();
function followerData(a) {
  const m = state.metrics.get(a.id);
  if (!m) return { snaps: [], api: new Map(), levels: new Map(), first: null, current: null };
  if (_fdCache.has(m)) return _fdCache.get(m);
  const snaps = [...(m.followersHistory || [])].sort((x, y) => x.date.localeCompare(y.date));
  const api = new Map();
  // Only YouTube's own daily numbers are reliable (gained − lost). Facebook's daily
  // "follows" disagree with its follower counts, and Instagram skips small accounts,
  // so those use our synced counts instead.
  if (a.platform === 'youtube') {
    for (const r of m.daily || []) if (typeof r.newFollowers === 'number') api.set(r.date, r.newFollowers);
  }
  const levels = new Map(snaps.map((h) => [h.date, h.followers]));
  if (snaps.length) {
    let d = snaps[0].date;
    let lv = snaps[0].followers;
    for (let i = 0; i < 400; i++) {
      const g = api.get(d);
      if (g == null) break;
      lv -= g;
      d = addDays(d, -1);
      levels.set(d, lv);
    }
  }
  const out = { snaps, api, levels, first: snaps[0]?.date || null, current: m.totals?.followers ?? null };
  _fdCache.set(m, out);
  return out;
}

const lastSnapOnOrBefore = (fd, d) => { let s = null; for (const x of fd.snaps) { if (x.date <= d) s = x; else break; } return s; };

/** Follower count at the end of day `d` (last known count carried forward). */
function levelOn(fd, d) {
  let best = null;
  let bestDate = '';
  for (const [k, v] of fd.levels) if (k <= d && k > bestDate) { best = v; bestDate = k; }
  return best;
}

function apiSum(fd, from, to) {
  let s = null;
  for (let d = from; d <= to; d = addDays(d, 1)) { const g = fd.api.get(d); if (g != null) s = (s ?? 0) + g; }
  return s;
}

/**
 * Net followers gained over [from, to] → { v, since } or null when unknown.
 * `since` is set when the number actually covers a longer stretch (a gap with no
 * sync before the range, or tracking that began inside the range).
 */
function rangeGain(fd, from, to) {
  const end = lastSnapOnOrBefore(fd, to);
  if (end && end.date >= from) {
    const start = lastSnapOnOrBefore(fd, addDays(from, -1));
    if (start) return { v: end.followers - start.followers, since: start.date < addDays(from, -1) ? start.date : null };
    // Tracking began inside the range: platform-reported days before it + our counts after.
    const first = fd.snaps.find((x) => x.date >= from);
    const before = first.date > from ? apiSum(fd, from, first.date) : null;
    if (first.date === end.date && before == null) return fd.api.size ? { v: apiSum(fd, from, to) ?? 0, since: null } : null;
    return { v: (before ?? 0) + (end.followers - first.followers), since: before == null ? first.date : null };
  }
  const s = apiSum(fd, from, to);
  return s == null ? null : { v: s, since: null };
}

/** Followers gained on day `d` → { v, since } or null when there was no sync that day. */
function gainOn(fd, d) {
  // Our synced counts first (actual change), then the platform's own daily number.
  const today = fd.snaps.find((x) => x.date === d);
  const prev = today ? lastSnapOnOrBefore(fd, addDays(d, -1)) : null;
  if (today && prev && prev.date === addDays(d, -1)) return { v: today.followers - prev.followers, since: null };
  if (fd.api.has(d)) return { v: fd.api.get(d), since: null };
  if (today && prev) return { v: today.followers - prev.followers, since: prev.date };
  return null;
}

const gv = (g) => (g == null ? null : g.v);
const signed = (v) => (v == null ? '<span class="na">—</span>' : `<span class="gain ${v > 0 ? 'up' : v < 0 ? 'down' : 'zero'}">${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmtFull(Math.abs(v))}</span>`);
const sinceNote = (since) => (since ? `<span class="since">since ${shortDate(since)}</span>` : '');
const shortPlat = { instagram: 'IG', facebook: 'FB', youtube: 'YT' };

/** Sum a list of {v, since} results; unknown only if all are unknown. */
function sumGains(list) {
  const known = list.filter(Boolean);
  if (!known.length) return null;
  const since = known.map((g) => g.since).filter(Boolean).sort()[0] || null;
  return { v: known.reduce((s, g) => s + g.v, 0), since };
}

function renderFollowers(accts, r) {
  const today = todayIso();
  const yday = addDays(today, -1);
  const fds = accts.map((a) => ({ a, fd: followerData(a) }));
  const plats = PLATFORM_ORDER.filter((p) => accts.some((a) => a.platform === p));
  const windows = [
    { label: 'Today so far', from: today, to: today },
    { label: 'Yesterday', from: yday, to: yday },
    { label: `${r.label} (date filter)`, from: r.from, to: r.to },
  ];

  // Tiles
  const nowTile = `
    <div class="card kpi">
      <div class="kpi-label">Followers now</div>
      <div class="kpi-value">${fmt(sum(fds.map((x) => x.fd.current)))}</div>
      ${plats.length > 1 ? `<div class="kpi-split">${plats.map((p) => `<span><i class="dot p-${p}"></i>${PLATFORMS[p].label} ${fmt(sum(fds.filter((x) => x.a.platform === p).map((x) => x.fd.current)))}</span>`).join('')}</div>` : ''}
    </div>`;
  $('#fl-tiles').innerHTML = nowTile + windows.map((w) => {
    const all = sumGains(fds.map((x) => rangeGain(x.fd, w.from, w.to)));
    return `
      <div class="card kpi">
        <div class="kpi-label">${w.label}</div>
        <div class="kpi-value">${signed(gv(all))}</div>
        <div class="kpi-sub">${all == null ? '<span class="na">no sync that day</span>' : sinceNote(all.since)}</div>
        ${plats.length > 1 ? `<div class="kpi-split">${plats.map((p) => `<span><i class="dot p-${p}"></i>${PLATFORMS[p].label} ${signed(gv(sumGains(fds.filter((x) => x.a.platform === p).map((x) => rangeGain(x.fd, w.from, w.to)))))}</span>`).join('')}</div>` : ''}
      </div>`;
  }).join('');

  // New followers per day (stacked)
  const to = r.to > today ? today : r.to;
  const days = [];
  for (let d = r.from; d <= to; d = addDays(d, 1)) days.push(d);
  let groups;
  if (state.v.flSplit === 'account') {
    const total = (x) => Math.abs(days.reduce((s, d) => s + (gv(gainOn(x.fd, d)) || 0), 0));
    const withData = fds.filter((x) => days.some((d) => gv(gainOn(x.fd, d))));
    const keep = new Set([...withData].sort((x, y) => total(y) - total(x)).slice(0, withData.length > 8 ? 7 : 8));
    const shown = withData.filter((x) => keep.has(x));
    const other = withData.filter((x) => !keep.has(x));
    groups = shown.map((x, i) => ({ label: `${x.a.name} · ${shortPlat[x.a.platform]}`, color: cssVar(`--s${i + 1}`), list: [x] }));
    if (other.length) groups.push({ label: `Other (${other.length})`, color: cssVar('--s-other'), list: other });
  } else {
    groups = plats.map((p) => ({ label: PLATFORMS[p].label, color: cssVar(PLATFORMS[p].color), list: fds.filter((x) => x.a.platform === p) }));
  }
  const series = groups.map((g) => ({ ...g, data: days.map((d) => gv(sumGains(g.list.map((x) => gainOn(x.fd, d))))) }));
  const gapDays = days.filter((d) => fds.some((x) => gainOn(x.fd, d)?.since));
  $('#legend-fl-gains').innerHTML = series.length > 1 ? series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('') : '';
  drawChart('fl-gains', $('#chart-fl-gains'), {
    type: 'bar',
    data: {
      labels: days.map((d) => shortDate(d)),
      datasets: series.map((s) => ({ label: s.label, data: s.data, backgroundColor: s.color, borderRadius: 3, maxBarThickness: 26 })),
    },
    options: baseOptions({
      stacked: true,
      fmtTick: (v) => (Number.isInteger(v) ? v : ''),
      tooltipLabel: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y == null ? 'no sync' : `${ctx.parsed.y > 0 ? '+' : ''}${ctx.parsed.y}`}`,
    }),
  });
  const firstTracked = fds.map((x) => x.fd.first).filter(Boolean).sort()[0];
  $('#note-fl').textContent = `Follower counts are saved on every sync (every 4 hours)${firstTracked ? `, starting ${shortDate(firstTracked)}` : ''}. `
    + 'For Instagram accounts under 100 followers the change between saved counts is used, since Instagram doesn\'t report their daily gains. '
    + (gapDays.length ? `Bars on ${gapDays.map(shortDate).join(', ')} include days when no sync ran.` : '');

  // Table
  const rows = fds.map((x) => ({ ...x, g: windows.map((w) => rangeGain(x.fd, w.from, w.to)) }))
    .sort((x, y) => (gv(y.g[2]) ?? -1e9) - (gv(x.g[2]) ?? -1e9) || (y.fd.current ?? 0) - (x.fd.current ?? 0));
  const cell = (g) => `${signed(gv(g))}${g?.since ? `<div class="since">since ${shortDate(g.since)}</div>` : ''}`;
  $('#fl-table thead th:last-child').textContent = r.label;
  $('#fl-table tbody').innerHTML = rows.map((x) => `
    <tr>
      <td class="left sticky-col">
        <div class="acct">${avatar(x.a)}
          <div><div class="name"><a href="/account/${encodeURIComponent(x.a.id)}" data-nav class="acct-link">${esc(x.a.name)}</a></div>
          <div class="meta"><i class="dot p-${x.a.platform}"></i>${PLATFORMS[x.a.platform].label}${x.a.handle ? ` · ${esc(x.a.handle)}` : ''}</div></div>
        </div>
      </td>
      <td><b>${fmtFull(x.fd.current)}</b></td>
      ${x.g.map((g) => `<td>${cell(g)}</td>`).join('')}
    </tr>`).join('');

  // Day-by-day log (newest first)
  const logDays = [...days].reverse().slice(0, 60);
  $('#fl-log').innerHTML = logDays.map((d) => {
    const changes = fds.map((x) => ({ x, g: gainOn(x.fd, d) })).filter((c) => c.g);
    const total = sumGains(changes.map((c) => c.g));
    const moved = changes.filter((c) => c.g.v !== 0).sort((p, q) => q.g.v - p.g.v);
    const label = d === today ? 'Today' : d === yday ? 'Yesterday' : parseIso(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    return `
      <div class="fl-day">
        <div class="fl-day-head"><span class="fl-date">${label}</span>${total == null ? '<span class="na">no sync</span>' : signed(total.v)}${total != null && changes.length < fds.length ? `<span class="since">${fds.length - changes.length} account${fds.length - changes.length === 1 ? '' : 's'} not synced</span>` : ''}</div>
        <div class="fl-chips">${total == null ? '<span class="na">No sync ran this day, so its changes show on the next synced day.</span>' : moved.length
    ? moved.map((c) => `<span class="fl-chip"><i class="dot p-${c.x.a.platform}"></i>${esc(c.x.a.name)} <span class="na">${shortPlat[c.x.a.platform]}</span> ${signed(c.g.v)}${c.g.since ? ` <span class="since">since ${shortDate(c.g.since)}</span>` : ''}</span>`).join('')
    : '<span class="na">No change</span>'}</div>
      </div>`;
  }).join('') || '<p class="muted small">No days in this range.</p>';

  // Total followers over time
  const lvSeries = plats.map((p) => {
    const list = fds.filter((x) => x.a.platform === p);
    return {
      label: PLATFORMS[p].label,
      color: cssVar(PLATFORMS[p].color),
      data: days.map((d) => {
        const vals = list.map((x) => levelOn(x.fd, d));
        return vals.some((v) => v == null) ? null : vals.reduce((s, v) => s + v, 0);
      }),
    };
  });
  $('#legend-fl-total').innerHTML = lvSeries.length > 1 ? lvSeries.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('') : '';
  drawChart('fl-total', $('#chart-fl-total'), {
    type: 'line',
    data: {
      labels: days.map((d) => shortDate(d)),
      datasets: lvSeries.map((s) => ({
        label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color, borderWidth: 2,
        pointRadius: 0, pointHoverRadius: 5, tension: 0.2, spanGaps: false,
      })),
    },
    options: baseOptions({ fmtTick: (v) => compact.format(v) }),
  });
}

$('#fl-split').addEventListener('change', (e) => { state.v.flSplit = e.target.value; changed(); });

/* ================= account page ================= */

function heroHtml(a, colorVar) {
  const m = state.metrics.get(a.id);
  return `
    <div class="hero-avatar">${avatar(a)}</div>
    <div class="hero-text">
      <div class="hero-name">${colorVar ? `<i class="dot" style="background:var(${colorVar})"></i>` : ''}${esc(a.name)}</div>
      <div class="meta"><i class="dot p-${a.platform}"></i>${PLATFORMS[a.platform].label}${a.handle ? ` · ${esc(a.handle)}` : ''}
        ${a.url ? ` · <a href="${esc(a.url)}" target="_blank" rel="noopener">open ↗</a>` : ''}</div>
      <div class="hero-sub">${fmtFull(m?.totals?.followers)} ${a.platform === 'youtube' ? 'subscribers' : 'followers'}${m?.totals?.posts != null ? ` · ${fmtFull(m.totals.posts)} posts all time` : ''}</div>
    </div>`;
}

function renderAccountPage(a, r) {
  const b = state.v.vs && state.v.vs !== a.id ? state.accounts.get(state.v.vs) : null;
  const pair = b ? [a, b] : [a];
  const colors = ['--s1', '--s2'];

  // Header + compare picker
  $('#acct-a').innerHTML = heroHtml(a, b ? colors[0] : null);
  $('#acct-b').hidden = !b;
  if (b) $('#acct-b').innerHTML = heroHtml(b, colors[1]);
  const others = enabledAccounts().filter((x) => x.id !== a.id);
  $('#acct-compare').innerHTML = `<option value="">Nobody</option>${PLATFORM_ORDER.map((p) => {
    const list = others.filter((x) => x.platform === p);
    return list.length ? `<optgroup label="${PLATFORMS[p].label}">${list.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.handle ? ` (${esc(x.handle)})` : ''}</option>`).join('')}</optgroup>` : '';
  }).join('')}`;
  $('#acct-compare').value = b ? b.id : '';

  // KPI tiles (A, and B underneath when comparing)
  const ma = acctMetrics(a, r.from, r.to, r.preset);
  const mb = b ? acctMetrics(b, r.from, r.to, r.preset) : null;
  const pa = acctMetrics(a, r.prevFrom, r.prevTo, null);
  const anyYt = pair.some((x) => x.platform === 'youtube');
  const anyIg = pair.some((x) => x.platform === 'instagram');
  const tiles = [
    ['followers', 'Followers'], ['newFollowers', 'New followers'], ['views', 'Views'], ['engagement', 'Engagements'],
    ['engRate', 'Engagement rate'], ['posts', 'Posts published'], ['avgViews', 'Avg views / post'],
    ...(anyYt ? [['watchMinutes', 'Watch time']] : []), ...(anyIg ? [['reach', 'Reach']] : []),
  ];
  // "Who's ahead" badge: the leader's color dot + how far ahead it is.
  const diff = (x, y, k) => {
    if (x == null || y == null || x === y) return '';
    const aLeads = x > y;
    const hi = aLeads ? x : y;
    const lo = aLeads ? y : x;
    let amt;
    if (k === 'engRate') amt = `${((hi - lo) * 100).toFixed(1)} pts`;
    else if (lo > 0) { const d = (hi - lo) / lo; amt = d >= 10 ? `${Math.round(d + 1)}×` : `${(d * 100).toFixed(0)}%`; } else return '';
    return `<span class="lead" title="${esc(aLeads ? a.name : b.name)} is ahead"><i class="dot" style="background:var(${aLeads ? colors[0] : colors[1]})"></i>ahead by ${amt}</span>`;
  };
  $('#acct-kpis').innerHTML = tiles.map(([k, label]) => `
    <div class="card kpi">
      <div class="kpi-label">${label}</div>
      <div class="kpi-value">${b ? `<i class="dot lg" style="background:var(${colors[0]})"></i>` : ''}${fmtMetric(k, ma[k])}</div>
      ${b
    ? `<div class="kpi-vs"><i class="dot" style="background:var(${colors[1]})"></i>${fmtMetric(k, mb[k])}</div><div class="kpi-sub">${diff(ma[k], mb[k], k)}</div>`
    : `<div class="kpi-sub">${k === 'followers' ? '' : k === 'engRate' ? deltaHtml(ma[k], pa[k], { asPoints: true }) : deltaHtml(ma[k], pa[k])}</div>`}
    </div>`).join('');

  // Trend: A vs B
  const metric = state.v.aMetric;
  let eff = state.v.aInterval;
  if (eff === 'day' && r.len > 120) eff = 'week';
  if (eff === 'week' && r.len > 730) eff = 'month';
  const to = r.to > todayIso() ? todayIso() : r.to;
  const days = [];
  for (let d = r.from; d <= to; d = addDays(d, 1)) days.push(d);
  const keys = [...new Set(days.map((d) => bucketKey(d, eff)))];
  const series = pair.map((x, i) => {
    const { map, has } = accountSeriesValues(x, metric, r.from, to);
    const vals = keys.map(() => (metric === 'posts' ? 0 : null));
    for (const [d, v] of map) { const j = keys.indexOf(bucketKey(d, eff)); if (j >= 0) vals[j] = (vals[j] ?? 0) + v; }
    return { label: x.name, sub: PLATFORMS[x.platform].label, color: cssVar(colors[i]), has, data: metric === 'watchMinutes' ? vals.map((v) => (v == null ? null : v / 60)) : vals };
  });
  $('#acct-trend-title').textContent = `${METRIC_LABEL[metric]}${eff === 'day' ? ' per day' : eff === 'week' ? ' per week' : ' per month'}`;
  $('#legend-acct').innerHTML = b ? series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)} <span class="na">· ${s.sub}</span></span>`).join('') : '';
  const missing = series.filter((s) => !s.has).map((s) => s.label);
  $('#note-acct').textContent = missing.length ? `No daily ${METRIC_LABEL[metric].toLowerCase()} for ${missing.join(' and ')}.` : '';
  const bars = metric === 'posts' || eff !== 'day';
  drawChart('acct', $('#chart-acct'), {
    type: bars ? 'bar' : 'line',
    data: {
      labels: keys.map((k) => bucketLabel(k, eff)),
      datasets: series.map((s) => ({
        label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color,
        borderWidth: bars ? 0 : 2, borderRadius: 4, pointRadius: 0, pointHoverRadius: 5,
        pointHoverBorderWidth: 2, pointHoverBorderColor: cssVar('--surface-1'), tension: 0.25, spanGaps: true, maxBarThickness: 24,
      })),
    },
    options: baseOptions({ fmtTick: (v) => compact.format(v), unit: metric === 'watchMinutes' ? ' h' : '' }),
  });

  // Average views per post by format and by day (side by side when comparing)
  const postSets = pair.map((x) => postsFor([x], r.from, r.to));
  const avgGroups = (list, keyFn, keys) => keys.map((k) => {
    const vs = list.filter((p) => keyFn(p) === k).map((p) => p.views).filter((v) => typeof v === 'number');
    return { avg: mean(vs), n: vs.length };
  });
  const typeKeys = [...new Set(postSets.flat().map((p) => p.type).filter(Boolean))];
  const grouped = (key, canvas, labels, keyFn, keys) => {
    const sets = postSets.map((list) => avgGroups(list, keyFn, keys));
    drawChart(key, canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: sets.map((gs, i) => ({
          label: pair[i].name,
          data: gs.map((g) => g.avg),
          backgroundColor: gs.map((g) => (g.n >= 3 ? cssVar(colors[i]) : `${cssVar(colors[i])}55`)),
          borderRadius: 4,
          maxBarThickness: 28,
          _n: gs.map((g) => g.n),
        })),
      },
      options: baseOptions({
        fmtTick: (v) => compact.format(v),
        tooltipLabel: (ctx) => ` ${ctx.dataset.label}: average ${fmtFull(ctx.parsed.y)} views · ${ctx.dataset._n[ctx.dataIndex]} posts`,
      }),
    });
  };
  grouped('acct-type', $('#chart-acct-type'), typeKeys.map((k) => TYPE_LABEL[k] || k), (p) => p.type, typeKeys);
  grouped('acct-day', $('#chart-acct-day'), IN.DAYS, (p) => { const d = postWhen(p); return d ? dayIdx(d) : null; }, [0, 1, 2, 3, 4, 5, 6]);
  const leg = b ? pair.map((x, i) => `<span><i style="background:var(${colors[i]})"></i>${esc(x.name)}</span>`).join('') : '';
  $('#legend-acct-type').innerHTML = leg;
  $('#legend-acct-day').innerHTML = leg;

  // What the top posts have in common (top vs rest, or A's top vs B's top)
  const topOf = (list) => {
    const ranked = rankPosts(list, 'views');
    const k = Math.min(10, Math.max(1, Math.round(ranked.length / 2)));
    return { top: ranked.slice(0, k).map((x) => x.p), rest: ranked.slice(k).map((x) => x.p), k };
  };
  const ta = topOf(postSets[0]);
  if (b) {
    const tb = topOf(postSets[1]);
    $('#acct-common').innerHTML = compareTableHtml([
      { label: `${a.name}: top ${ta.k}`, dot: cssVar(colors[0]), posts: ta.top },
      { label: `${b.name}: top ${tb.k}`, dot: cssVar(colors[1]), posts: tb.top },
    ]);
  } else {
    $('#acct-common').innerHTML = postSets[0].length
      ? compareTableHtml([{ label: `Top ${ta.k} by views`, dot: cssVar(colors[0]), posts: ta.top }, { label: 'All other posts', posts: ta.rest }], { hidePlatform: true })
      : '<tbody><tr><td class="left muted">No posts in this range.</td></tr></tbody>';
  }

  // Top posts per account
  const sortKey = state.v.aSort;
  $('#acct-posts').classList.toggle('two', !!b);
  $('#acct-posts').innerHTML = pair.map((x, i) => {
    const list = postsFor([x], r.from, r.to).map((p) => ({ p, v: IN.metricOf(p, sortKey === 'recent' ? 'views' : sortKey) }));
    if (sortKey === 'recent') list.sort((m, n) => String(n.p.date).localeCompare(String(m.p.date)));
    else list.sort((m, n) => (n.v ?? -1) - (m.v ?? -1));
    const metricForRow = sortKey === 'recent' ? 'views' : sortKey;
    return `<div>${b ? `<h3><i class="dot" style="background:var(${colors[i]})"></i>${esc(x.name)}</h3>` : ''}
      <div class="rank-list">${list.slice(0, 8).map((y) => postRowHtml({ ...y, raw: y.v }, metricForRow, false)).join('') || '<p class="muted small">No posts in this range.</p>'}</div></div>`;
  }).join('');
}

$('#acct-compare').addEventListener('change', (e) => { state.v.vs = e.target.value; changed(); });
$('#a-metric').addEventListener('change', (e) => { state.v.aMetric = e.target.value; changed(); });
$('#a-interval').addEventListener('change', (e) => { state.v.aInterval = e.target.value; changed(); });
$('#a-post-sort').addEventListener('change', (e) => { state.v.aSort = e.target.value; changed(); });

/* ================= demo data (localhost only) ================= */

function loadDemo() {
  state.user = { email: 'demo@localhost' };
  $('#user-initial').textContent = 'D';
  show('app');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const names = {
    instagram: ['Curiosity Pop', 'Ek Tha Bharat', 'Pick Fast', 'toonnestjungle', 'World to Scale'],
    facebook: ['Curiosity Pop', 'Ek Tha Bharat', 'Pick Fast', 'ToonNest', 'The World to Scale'],
    youtube: ['Curiosity Pop', 'ToonNest'],
  };
  const types = { instagram: ['reel', 'reel', 'image', 'carousel'], facebook: ['video', 'image', 'text', 'link'], youtube: ['video', 'short', 'short'] };
  const today = todayIso();
  for (const p of PLATFORM_ORDER) {
    names[p].forEach((n, i) => {
      const id = `${p}_${i}`;
      const base = 300 + rnd() * 20000;
      state.accounts.set(id, { id, platform: p, name: n, handle: p === 'facebook' ? '' : `@${n.toLowerCase().replace(/\W+/g, '')}`, enabled: true, status: 'ok' });
      const daily = [];
      for (let d = 180; d >= 1; d--) {
        const date = addDays(today, -d);
        daily.push({
          date,
          views: Math.round(base * (0.05 + rnd() * 0.08) * (1 + (180 - d) / 300)),
          engagement: Math.round(base * rnd() * 0.01),
          reach: p === 'instagram' ? Math.round(base * rnd() * 0.05) : undefined,
          newFollowers: p === 'instagram' && d > 30 ? undefined : Math.round((rnd() - 0.15) * base * 0.002),
          watchMinutes: p === 'youtube' ? Math.round(base * rnd() * 0.3) : undefined,
        });
      }
      const posts = Array.from({ length: 30 }, (_, k) => {
        const type = types[p][k % types[p].length];
        const topic = ['how volcanoes work', 'top 10 space facts', 'behind the scenes', 'new cartoon episode', 'quick science tip'][k % 5];
        const boost = (type === 'reel' || type === 'short' ? 2.2 : 1) * (k % 5 === 1 ? 1.8 : 1);
        const views = Math.round(rnd() * base * 0.5 * boost);
        const tags = ['#science', '#facts', '#space', '#kids', '#cartoon', '#india', '#viral', '#learn'].slice(0, k % 9);
        return {
          id: `${id}_${k}`,
          caption: `${topic} ${'and more amazing details '.repeat(k % 4)}${tags.join(' ')}`,
          duration: p === 'youtube' ? (type === 'short' ? 30 + (k % 5) * 20 : 200 + k * 40) : undefined,
          title: `${n} post ${k + 1}: ${topic}`,
          date: new Date(Date.now() - (k * 3 + 1 + rnd() * 2) * 86400000).toISOString(),
          type,
          views, reach: p === 'instagram' ? Math.round(views * 0.7) : undefined,
          likes: Math.round(views * rnd() * 0.08), comments: Math.round(views * rnd() * 0.01),
          shares: Math.round(views * rnd() * 0.01), saves: p === 'instagram' ? Math.round(views * rnd() * 0.01) : undefined,
        };
      });
      state.metrics.set(id, {
        totals: { followers: Math.round(base) },
        daily: daily.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined))),
        posts,
        periods: {},
        followersHistory: (() => {
          const hist = [];
          let lv = Math.round(base);
          for (let d = 0; d < 14; d++) { hist.unshift({ date: addDays(today, -d), followers: lv }); lv -= Math.round(rnd() * 5 - 1); }
          return hist;
        })(),
        updatedAt: { toMillis: () => Date.now() - 3600000 * (1 + i) },
        warnings: [],
      });
    });
  }
  state.sync = { state: 'done', finishedAt: { toMillis: () => Date.now() - 1800000 }, warnings: [] };
  state.github = { token: 'x' };
  renderSync();
  renderAll();
  renderAccountList();
}

/* ================= boot ================= */

loadState();
window.addEventListener('hashchange', () => { loadState(); renderAll(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderAll());
setInterval(renderSync, 60000);
