import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, onSnapshot, setDoc, updateDoc, addDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ALLOWED_EMAILS, SITE_URL, META, GOOGLE, GITHUB } from './config.js';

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
  if (out.newFollowers == null && m?.followersHistory?.length) {
    const before = m.followersHistory.filter((h) => h.date <= from).pop();
    const last = m.followersHistory.filter((h) => h.date <= to).pop() || m.followersHistory[m.followersHistory.length - 1];
    if (before && last && last.date > before.date) out.newFollowers = last.followers - before.followers;
  }
  if (a.platform !== 'youtube') out.watchMinutes = null;
  const posts = postsInRange(m, from, to);
  out.posts = m ? posts.length : null;
  const withViews = posts.filter((p) => typeof p.views === 'number');
  out.avgViews = withViews.length ? withViews.reduce((s, p) => s + p.views, 0) / withViews.length : null;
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
  const all = enabledAccounts();
  $('#empty-state').hidden = all.length > 0;
  const accts = visibleAccounts();
  $('#no-match').hidden = !(all.length && !accts.length);
  $('#dashboard').hidden = !accts.length;
  renderFilterSummary(all, accts);
  if (!accts.length) return;
  const r = resolveRange();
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
  if (!state.f.compare || cur == null || prev == null) return '';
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
    { label: 'Views', value: fmt(cur.views), sub: `${deltaHtml(cur.views, prev.views)}${vs && cur.views != null ? `<span class="muted">${vs}</span>` : ''}`, split: byPlatform('views') },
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
            <div class="name">${x.a.url ? `<a href="${esc(x.a.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(x.a.name || x.a.id)}</a>` : esc(x.a.name || x.a.id)}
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
        const views = Math.round(rnd() * base * 0.8);
        return {
          id: `${id}_${k}`,
          title: `${n} post ${k + 1}: ${['how volcanoes work', 'top 10 facts', 'behind the scenes', 'new episode', 'quick tip'][k % 5]}`,
          date: new Date(Date.now() - (k * 3 + 1 + rnd() * 2) * 86400000).toISOString(),
          type: types[p][k % types[p].length],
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
        followersHistory: [],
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
