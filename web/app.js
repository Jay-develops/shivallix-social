import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, onSnapshot, setDoc, updateDoc, addDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ALLOWED_EMAILS, SITE_URL, META, GOOGLE, GITHUB } from './config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const PLATFORMS = {
  facebook: { label: 'Facebook', cssVar: '--p-facebook' },
  instagram: { label: 'Instagram', cssVar: '--p-instagram' },
  youtube: { label: 'YouTube', cssVar: '--p-youtube' },
};
const PLATFORM_ORDER = ['instagram', 'facebook', 'youtube'];

const state = {
  user: null,
  range: 30,
  platform: 'all',
  accounts: new Map(),   // id -> account doc
  metrics: new Map(),    // id -> metrics doc
  sync: null,
  github: null,
  sort: { key: 'followers', dir: 'desc' },
  unsub: [],
  charts: {},
};

/* ---------------- views ---------------- */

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

/* ---------------- auth ---------------- */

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
  if (confirmSignOut()) signOut(auth);
});
function confirmSignOut() {
  // A lightweight inline confirm without a blocking dialog.
  const b = $('#btn-user');
  if (b.dataset.armed) { delete b.dataset.armed; return true; }
  b.dataset.armed = '1';
  toast(`Signed in as ${state.user?.email}. Click your avatar again to sign out.`);
  setTimeout(() => delete b.dataset.armed, 4000);
  return false;
}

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

/* ---------------- data ---------------- */

function subscribe() {
  state.unsub.push(onSnapshot(collection(db, 'social_accounts'), (snap) => {
    state.accounts = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    render();
    renderAccountList();
  }, (e) => showBanner(`Can't read accounts: ${e.message}`, true)));

  state.unsub.push(onSnapshot(collection(db, 'social_metrics'), (snap) => {
    state.metrics = new Map(snap.docs.map((d) => [d.id, d.data()]));
    render();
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

/* ---------------- sync (GitHub Actions) ---------------- */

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
  // "Queued" = we asked GitHub to start a run, and no run has reported in since
  // (60 s of slack for clock differences between this browser and the runner).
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

/* ---------------- OAuth connect flows ---------------- */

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
    client_id: META.appId,
    redirect_uri: META_REDIRECT,
    config_id: META.configId,
    response_type: 'code',
    state: newState('meta'),
  });
  location.href = u.toString();
});

$('#btn-connect-yt').addEventListener('click', () => {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: GOOGLE.clientId,
    redirect_uri: YT_REDIRECT,
    response_type: 'code',
    scope: GOOGLE.scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    state: newState('youtube'),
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
      type,
      code,
      redirectUri: type === 'meta' ? META_REDIRECT : YT_REDIRECT,
      createdBy: state.user.email,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    showBanner(`Couldn't save the connection: ${e.message}`, true);
    return;
  }
  // The code expires in ~10 minutes, so the sync must run now.
  const ok = await triggerSync(`connect-${type}`);
  if (ok) toast(`${type === 'meta' ? 'Facebook + Instagram' : 'YouTube'} connected. Pulling the first numbers now…`, 6000);
}

/* ---------------- settings drawer ---------------- */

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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDrawer(); });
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
  try {
    await updateDoc(doc(db, 'social_accounts', id), { enabled: e.target.checked });
  } catch (err) {
    e.target.checked = !e.target.checked;
    toast(`Couldn't update: ${err.message}`);
  }
});

/* ---------------- filters ---------------- */

function bindSeg(id, key, attr, parse = (v) => v) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $$(`${id} button`).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    state[key] = parse(b.dataset[attr]);
    try { localStorage.setItem(`social.${key}`, String(state[key])); } catch { /* storage unavailable */ }
    render();
  });
}
bindSeg('#range-seg', 'range', 'range', Number);
bindSeg('#platform-seg', 'platform', 'platform');
try {
  const r = Number(localStorage.getItem('social.range'));
  if ([7, 30, 90].includes(r)) { state.range = r; $$('#range-seg button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.range) === r))); }
  const p = localStorage.getItem('social.platform');
  if (p && (p === 'all' || PLATFORMS[p])) { state.platform = p; $$('#platform-seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.platform === p))); }
} catch { /* storage unavailable */ }

/* ---------------- render ---------------- */

function visibleAccounts() {
  return [...state.accounts.values()].filter((a) => a.enabled !== false
    && (state.platform === 'all' || a.platform === state.platform));
}

function periodOf(m, range) { return m?.periods?.[String(range)] || {}; }

function sumOrNull(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
}

function render() {
  if (!state.user) return;
  const all = [...state.accounts.values()].filter((a) => a.enabled !== false);
  $('#empty-state').hidden = all.length > 0;
  $('#dashboard').hidden = all.length === 0;
  if (!all.length) return;
  const accts = visibleAccounts();
  renderKpis(accts);
  renderCharts(accts);
  renderTable(accts);
  renderPosts(accts);
}

function renderKpis(accts) {
  const r = state.range;
  const byPlatform = (fn) => PLATFORM_ORDER
    .filter((p) => accts.some((a) => a.platform === p))
    .map((p) => [p, sumOrNull(accts.filter((a) => a.platform === p).map(fn))]);

  const followers = (a) => state.metrics.get(a.id)?.totals?.followers;
  const gained = (a) => periodOf(state.metrics.get(a.id), r).newFollowers;
  const views = (a) => periodOf(state.metrics.get(a.id), r).views;
  const eng = (a) => periodOf(state.metrics.get(a.id), r).engagement;
  const watch = (a) => periodOf(state.metrics.get(a.id), r).watchMinutes;

  const totalGained = sumOrNull(accts.map(gained));
  const tiles = [
    {
      label: 'Followers & subscribers',
      value: sumOrNull(accts.map(followers)),
      sub: totalGained == null ? `across ${accts.length} account${accts.length === 1 ? '' : 's'}`
        : `<span class="${totalGained > 0 ? 'up' : ''}">${totalGained > 0 ? '+' : ''}${fmt(totalGained)}</span> in ${r} days`,
      split: byPlatform(followers),
    },
    { label: `Views · ${r} days`, value: sumOrNull(accts.map(views)), split: byPlatform(views) },
    { label: `Engagements · ${r} days`, value: sumOrNull(accts.map(eng)), sub: 'likes, comments, shares, saves', split: byPlatform(eng) },
    {
      label: `YouTube watch time · ${r} days`,
      value: sumOrNull(accts.map(watch)),
      format: (v) => `${fmt(v / 60)} hrs`,
      sub: accts.some((a) => a.platform === 'youtube') ? 'hours watched' : 'no YouTube channel in view',
    },
  ];
  $('#kpis').innerHTML = tiles.map((t) => `
    <div class="card kpi">
      <div class="kpi-label">${t.label}</div>
      <div class="kpi-value">${t.value == null ? '<span class="na">—</span>' : (t.format ? t.format(t.value) : fmt(t.value))}</div>
      ${t.sub ? `<div class="kpi-sub">${t.sub}</div>` : ''}
      ${t.split && t.split.length > 1 ? `<div class="kpi-split">${t.split.map(([p, v]) => `<span><i class="dot p-${p}"></i>${PLATFORMS[p].label} ${v == null ? '—' : fmt(v)}</span>`).join('')}</div>` : ''}
    </div>`).join('');
}

function dateList(range) {
  const out = [];
  const today = new Date();
  for (let i = range; i >= 1; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function seriesFor(accts, key) {
  const dates = dateList(state.range);
  const series = [];
  const missing = [];
  for (const p of PLATFORM_ORDER) {
    const pa = accts.filter((a) => a.platform === p);
    if (!pa.length) continue;
    const maps = pa.map((a) => new Map((state.metrics.get(a.id)?.daily || [])
      .filter((d) => typeof d[key] === 'number').map((d) => [d.date, d[key]])));
    const hasAny = maps.some((m) => m.size > 0);
    if (!hasAny) { missing.push(PLATFORMS[p].label); continue; }
    series.push({
      platform: p,
      data: dates.map((dt) => sumOrNull(maps.map((m) => m.get(dt)))),
    });
  }
  return { dates, series, missing };
}

function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

function renderCharts(accts) {
  drawLine('views', seriesFor(accts, 'views'), 'Views');
  drawLine('followers', seriesFor(accts, 'newFollowers'), 'New followers');
}

function drawLine(key, { dates, series, missing }, unit) {
  const canvas = $(`#chart-${key}`);
  const note = $(`#note-${key}`);
  note.textContent = missing.length
    ? `${missing.join(' and ')} ${missing.length > 1 ? "don't" : "doesn't"} report this per day${key === 'views' ? ' (totals are still in the tiles above)' : ''}.`
    : '';
  $(`#legend-${key}`).innerHTML = series.length > 1
    ? series.map((s) => `<span><i style="background:var(--p-${s.platform})"></i>${PLATFORMS[s.platform].label}</span>`).join('')
    : '';
  renderChartTable(key, dates, series, unit);

  if (!window.Chart) { setTimeout(() => drawLine(key, { dates, series, missing }, unit), 200); return; }
  const grid = cssVar('--grid');
  const muted = cssVar('--text-muted');
  const surface = cssVar('--surface-1');
  const labels = dates.map((d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }));
  const datasets = series.map((s) => ({
    label: PLATFORMS[s.platform].label,
    data: s.data,
    borderColor: cssVar(`--p-${s.platform}`),
    backgroundColor: cssVar(`--p-${s.platform}`),
    borderWidth: 2,
    pointRadius: 0,
    pointHoverRadius: 5,
    pointHoverBorderWidth: 2,
    pointHoverBorderColor: surface,
    tension: 0.25,
    spanGaps: true,
  }));

  state.charts[key]?.destroy();
  state.charts[key] = new window.Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: cssVar('--text-primary'),
          titleColor: surface,
          bodyColor: surface,
          padding: 10,
          boxWidth: 8,
          boxHeight: 8,
          usePointStyle: true,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y == null ? '—' : ctx.parsed.y.toLocaleString()}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: cssVar('--axis') },
          ticks: { color: muted, maxTicksLimit: 6, maxRotation: 0, font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: grid },
          border: { display: false },
          ticks: { color: muted, maxTicksLimit: 5, font: { size: 11 }, callback: (v) => compact.format(v) },
        },
      },
    },
    plugins: [crosshair],
  });
}

// Vertical hairline at the hovered date.
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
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

function renderChartTable(key, dates, series, unit) {
  const el = $(`#table-${key}`);
  if (!series.length) { el.innerHTML = '<p class="muted small">No daily data yet.</p>'; return; }
  el.innerHTML = `<table class="data"><thead><tr><th class="left">Date</th>${series.map((s) => `<th>${PLATFORMS[s.platform].label}</th>`).join('')}</tr></thead><tbody>${
    dates.slice().reverse().map((d, i) => {
      const idx = dates.length - 1 - i;
      return `<tr><td class="left">${d}</td>${series.map((s) => `<td>${s.data[idx] == null ? '—' : s.data[idx].toLocaleString()}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table>`;
  el.setAttribute('aria-label', `${unit} per day`);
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

function rowData(a) {
  const m = state.metrics.get(a.id);
  const p = periodOf(m, state.range);
  return {
    a,
    name: (a.name || '').toLowerCase(),
    followers: m?.totals?.followers ?? null,
    newFollowers: p.newFollowers ?? null,
    views: p.views ?? null,
    engagement: p.engagement ?? null,
    watchMinutes: a.platform === 'youtube' ? (p.watchMinutes ?? null) : null,
    updated: m?.updatedAt?.toMillis?.() ?? 0,
    warnings: m?.warnings || [],
  };
}

function renderTable(accts) {
  const rows = accts.map(rowData);
  const { key, dir } = state.sort;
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
  $('#accounts-count').textContent = `${accts.length} shown`;
  const num = (v, f = fmtFull) => (v == null ? '<span class="na">—</span>' : f(v));
  $('#accounts-table tbody').innerHTML = rows.map((r) => `
    <tr>
      <td class="left">
        <div class="acct">
          ${avatar(r.a)}
          <div>
            <div class="name">${r.a.url ? `<a href="${esc(r.a.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(r.a.name || r.a.id)}</a>` : esc(r.a.name || r.a.id)}
              ${r.a.status === 'error' || r.warnings.length ? `<span class="warn-dot" title="${esc([r.a.error, ...r.warnings].filter(Boolean).join('\n'))}">!</span>` : ''}</div>
            <div class="meta"><i class="dot p-${r.a.platform}"></i>${PLATFORMS[r.a.platform]?.label || ''}${r.a.handle ? ` · ${esc(r.a.handle)}` : ''}</div>
          </div>
        </div>
      </td>
      <td>${num(r.followers)}</td>
      <td>${num(r.newFollowers, (v) => `${v > 0 ? '+' : ''}${fmtFull(v)}`)}</td>
      <td>${num(r.views)}</td>
      <td>${num(r.engagement)}</td>
      <td>${num(r.watchMinutes, (v) => fmtFull(Math.round(v / 60)))}</td>
      <td class="left muted">${r.updated ? timeAgo(r.updated) : '—'}</td>
    </tr>`).join('');
}

$('#accounts-table thead').addEventListener('click', (e) => {
  const th = e.target.closest('th[data-sort]');
  if (!th) return;
  const key = th.dataset.sort;
  state.sort = state.sort.key === key
    ? { key, dir: state.sort.dir === 'asc' ? 'desc' : 'asc' }
    : { key, dir: key === 'name' ? 'asc' : 'desc' };
  render();
});

function renderPosts(accts) {
  const cutoff = Date.now() - state.range * 86400000;
  const posts = [];
  for (const a of accts) {
    for (const p of state.metrics.get(a.id)?.topPosts || []) {
      if (p.date && Date.parse(p.date) < cutoff) continue;
      posts.push({ ...p, account: a, score: (p.likes || 0) + (p.comments || 0) + (p.shares || 0) + (p.saves || 0) });
    }
  }
  posts.sort((x, y) => y.score - x.score || (y.views || 0) - (x.views || 0));
  const top = posts.slice(0, 12);
  $('#posts').innerHTML = top.length ? top.map((p) => `
    <a class="post" href="${esc(p.url || p.account.url || '#')}" target="_blank" rel="noopener">
      ${p.thumb ? `<img class="post-thumb" src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="post-thumb"></div>'}
      <div class="post-body">
        <div class="post-acct"><i class="dot p-${p.account.platform}"></i>${esc(p.account.name || '')}</div>
        <div class="post-title">${esc(p.title || '(no caption)')}</div>
        <div class="post-stats">
          ${p.views != null ? `<span><b>${fmt(p.views)}</b> views</span>` : ''}
          <span><b>${fmt(p.likes || 0)}</b> likes</span>
          <span><b>${fmt(p.comments || 0)}</b> comments</span>
          ${p.shares ? `<span><b>${fmt(p.shares)}</b> shares</span>` : ''}
        </div>
        <div class="muted small">${p.date ? new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</div>
      </div>
    </a>`).join('') : `<p class="muted small">No posts in the last ${state.range} days.</p>`;
}

/* ---------------- helpers ---------------- */

function sortedAccounts(list) {
  return list.sort((a, b) => PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform)
    || (a.name || '').localeCompare(b.name || ''));
}

function avatar(a) {
  return a.avatar
    ? `<img src="${esc(a.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : '<span class="ph"></span>';
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
function fmt(v) { return v == null ? '—' : (Math.abs(v) < 10000 ? Math.round(v).toLocaleString() : compact.format(v)); }
function fmtFull(v) { return v == null ? '—' : Math.round(v).toLocaleString(); }

function timeAgo(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loadDemo() {
  state.user = { email: 'demo@localhost' };
  $('#user-initial').textContent = 'D';
  show('app');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const names = {
    instagram: ['Shivallix Studio', 'Curiosity Pop', 'ToonNest', 'Dukaan Daily', 'Gains & Grind'],
    facebook: ['Shivallix Agency', 'Curiosity Pop', 'ToonNest Reels', 'Dukaan Booster', 'OmniSell'],
    youtube: ['Shivallix', 'Curiosity Pop', 'ToonNest', 'Dukaan Kit', 'BiteBurn AI'],
  };
  for (const p of PLATFORM_ORDER) {
    names[p].forEach((n, i) => {
      const id = `${p}_${i}`;
      const base = 2000 + rnd() * 60000;
      state.accounts.set(id, { id, platform: p, name: n, handle: p === 'facebook' ? '' : `@${n.toLowerCase().replace(/\W+/g, '')}`, enabled: true, status: i === 3 && p === 'facebook' ? 'error' : 'ok', error: 'Example: token expired' });
      const daily = dateList(90).map((date) => ({
        date,
        views: p === 'instagram' ? undefined : Math.round(base * (0.05 + rnd() * 0.08)),
        newFollowers: Math.round((rnd() - 0.15) * base * 0.002),
        engagement: Math.round(base * rnd() * 0.01),
        watchMinutes: p === 'youtube' ? Math.round(base * rnd() * 0.3) : undefined,
      }));
      const periods = {};
      for (const r of [7, 30, 90]) {
        const rows = daily.slice(-r);
        const s = (k) => (rows.some((x) => typeof x[k] === 'number') ? rows.reduce((a, x) => a + (x[k] || 0), 0) : undefined);
        periods[r] = { views: p === 'instagram' ? Math.round(base * 0.9 * r / 7) : s('views'), engagement: s('engagement'), newFollowers: s('newFollowers'), watchMinutes: s('watchMinutes') };
      }
      state.metrics.set(id, {
        totals: { followers: Math.round(base) },
        daily: daily.map((d) => (p === 'instagram' && dateList(90).indexOf(d.date) < 60 ? { date: d.date } : d)),
        periods,
        updatedAt: { toMillis: () => Date.now() - 3600000 * (1 + i) },
        topPosts: Array.from({ length: 3 }, (_, k) => ({ id: `${id}_${k}`, title: `${n} post ${k + 1}: a sample caption that runs a little long to test clamping`, date: new Date(Date.now() - (k * 9 + 1) * 86400000).toISOString(), likes: Math.round(rnd() * 900), comments: Math.round(rnd() * 80), shares: Math.round(rnd() * 40), views: p === 'facebook' ? undefined : Math.round(rnd() * 9000) })),
        warnings: [],
      });
    });
  }
  state.sync = { state: 'done', finishedAt: { toMillis: () => Date.now() - 1800000 }, warnings: [] };
  state.github = { token: 'x' };
  renderSync();
  render();
  renderAccountList();
}

// Re-render charts when the OS theme flips so colors follow.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());
setInterval(renderSync, 60000);
