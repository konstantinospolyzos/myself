/* MYSELF: how you feel in the morning, at work, after work and at night.
   Everything is saved on the device first, then synced to one JSON file in your
   Google Drive through your own Google Apps Script (see apps-script/Code.gs). */
(() => {
  'use strict';

  const VERSION = '1.0';

  // ---------- What you can log ----------
  const FACE = 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z';
  const FEELINGS = [
    { id: 'excited', label: 'Excited', color: '#FFD60A', score: 2, d: FACE + 'M7.8 10.2q1.2-1.6 2.4 0M13.8 10.2q1.2-1.6 2.4 0M7.5 13.5h9a4.5 4.5 0 0 1-9 0Z' },
    { id: 'happy', label: 'Happy', color: '#30D158', score: 1.2, d: FACE + 'M9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0' },
    { id: 'ok', label: 'OK', color: '#66D4CF', score: 0.3, d: FACE + 'M9 10h.01M15 10h.01M9 15h6' },
    { id: 'sad', label: 'Sad', color: '#5AC8FA', score: -1, d: FACE + 'M7.6 8.8 10 7.8M14 7.8l2.4 1M9 11.2h.01M15 11.2h.01M9 16.5a3.5 3.5 0 0 1 6 0' },
    { id: 'frustrated', label: 'Frustrated', color: '#FF453A', score: -1.3, d: FACE + 'M7.6 8 10 9.2M14 9.2l2.4-1.2M9 11.6h.01M15 11.6h.01M8.8 16.2l1.6-1 1.6 1 1.6-1 1.6 1' },
    { id: 'light-stress', label: 'Light stress', color: '#FFB340', score: -0.5, d: FACE + 'M9 10h.01M15 10h.01M8.5 15.5q1.75-1.5 3.5 0t3.5 0' },
    { id: 'too-stressed', label: 'Too stressed', color: '#FF7A2F', score: -1.5, d: FACE + 'M8 8.5l2 1.5-2 1.5M16 8.5l-2 1.5 2 1.5M8.5 16q1.75-1.5 3.5 0t3.5 0' },
    { id: 'brainfog', label: 'Brainfog', color: '#AEAEB2', score: -0.6, d: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9ZM7.2 11.8h.01M10.8 11.8h.01M8 15h2' },
    { id: 'stress-headache', label: 'Stress headache', color: '#DA8FFF', score: -1.5, d: FACE + 'M12.8 4.8l-1.6 2.1h2.2l-1.6 2.1M8 11.8h2.5M13.5 11.8H16M9.5 16.8a3 3 0 0 1 5 0' },
    { id: 'panic-attack', label: 'Panic attack', color: '#FF5C8A', score: -2.5, d: FACE + 'M7.6 7.4 9.8 6.6M14.2 6.6l2.2.8M10.3 10.6a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0M16.3 10.6a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0M13.8 16a1.8 2.2 0 1 1-3.6 0 1.8 2.2 0 1 1 3.6 0' }
  ];
  const FEELING = {};
  FEELINGS.forEach((f, i) => { f.order = i; FEELING[f.id] = f; });
  const ALIASES = { angry: 'frustrated' };

  const PERIODS = [
    { id: 'morning', name: 'Morning', color: '#FF9F0A', icon: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41' },
    { id: 'work', name: 'Work', color: '#409CFF', icon: 'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z' },
    { id: 'afterWork', name: 'After Work', color: '#BF5AF2', icon: 'M12 10V2M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M16 6l-4 4-4-4M16 18a4 4 0 0 0-8 0' },
    { id: 'night', name: 'Night', color: '#7D7AFF', icon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' }
  ];
  const DAY_TYPES = [
    { id: 'office', label: 'Office' },
    { id: 'wfh', label: 'WFH' },
    { id: 'off', label: 'Vacation / holiday' }
  ];
  // A day's colour is the average of the feelings logged for it.
  const LEVELS = [
    { name: 'Great', color: '#30D158', min: 1.5 },
    { name: 'Good', color: '#A4E464', min: 0.75 },
    { name: 'Fine', color: '#FFD60A', min: 0 },
    { name: 'Low', color: '#FF9F0A', min: -1 },
    { name: 'Rough', color: '#FF453A', min: -Infinity }
  ];
  const ICONS = {
    left: 'm15 5-7 7 7 7',
    right: 'm9 5 7 7-7 7',
    cloudCheck: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9ZM9.5 14.5l2 2 3.5-3.5',
    cloudOff: 'm2 2 20 20M5.78 5.78A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.31-.19M21.53 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7 7 0 0 0 10 5.07',
    sync: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5',
    alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM12 9v4M12 17h.01',
    today: 'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z',
    stats: 'M8 2v4M16 2v4M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01',
    house: 'M3 10.5 12 3l9 7.5M5 9v11h14V9',
    sun: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22',
    check: 'M5 12.5 9.5 17 19 7.5'
  };
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // ---------- Small helpers ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const todayKey = () => keyOf(new Date(Date.now() - 4 * 3600 * 1000)); // a day lasts until 4 am
  const weekStart = (d) => addDays(d, -((d.getDay() + 6) % 7));
  const isWeekend = (k) => { const g = fromKey(k).getDay(); return g === 0 || g === 6; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const svg = (d, cls = '', extra = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra ? ' ' + extra : ''}><path d="${d}"/></svg>`;
  const faceSvg = (f, width) => `<svg viewBox="0 0 24 24" fill="none" stroke="${f.color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${f.d}"/></svg>`;
  const isTyping = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT'); };

  // ---------- Saved data ----------
  const STORE = { data: 'myself.data', dirty: 'myself.dirty', settings: 'myself.settings' };
  const load = (k, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; }
  };
  let data = load(STORE.data, null);
  if (!data || !data.days || typeof data.days !== 'object') data = { app: 'MYSELF', version: 1, days: {} };
  const dirty = load(STORE.dirty, {}); // day key -> timestamp of the change that still has to reach Drive
  const settings = Object.assign({ url: '', key: '', lastSync: '', fileUrl: '', statsPeriod: 'morning' }, load(STORE.settings, {}));

  let saveTimer = 0;
  function persist(now) {
    clearTimeout(saveTimer);
    const write = () => {
      try {
        localStorage.setItem(STORE.data, JSON.stringify(data));
        localStorage.setItem(STORE.dirty, JSON.stringify(dirty));
      } catch (e) {
        toast('Could not save on this device');
      }
    };
    if (now) write(); else saveTimer = setTimeout(write, 200);
  }
  const saveSettings = () => { try { localStorage.setItem(STORE.settings, JSON.stringify(settings)); } catch (e) { /* storage full or blocked */ } };

  function normalizeDay(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const day = {
      dayType: DAY_TYPES.some((t) => t.id === src.dayType) ? src.dayType : null,
      updated: typeof src.updated === 'string' ? src.updated : ''
    };
    PERIODS.forEach((p) => {
      const e = src[p.id] && typeof src[p.id] === 'object' ? src[p.id] : {};
      const ids = [];
      (Array.isArray(e.feelings) ? e.feelings : []).forEach((id) => {
        const real = FEELING[id] ? id : ALIASES[id];
        if (real && !ids.includes(real)) ids.push(real);
      });
      day[p.id] = { feelings: ids, note: typeof e.note === 'string' ? e.note : '' };
    });
    return day;
  }
  const getDay = (k) => normalizeDay(data.days[k]);
  function changeDay(k, mutate) {
    const day = getDay(k);
    mutate(day);
    day.updated = new Date().toISOString();
    data.days[k] = day;
    dirty[k] = day.updated;
    persist();
    queueSync();
    return day;
  }

  const sortIds = (ids) => ids.slice().sort((a, b) => FEELING[a].order - FEELING[b].order);
  const avgScore = (ids) => ids.reduce((s, id) => s + FEELING[id].score, 0) / ids.length;
  const levelFor = (v) => LEVELS.find((l) => v >= l.min);
  const levelOf = (ids) => (ids.length ? levelFor(avgScore(ids)) : null);
  const allIds = (day) => PERIODS.reduce((a, p) => a.concat(day[p.id].feelings), []);
  const typeOf = (k, day) => day.dayType || (isWeekend(k) ? 'off' : 'office');
  const hasFeelings = (day) => PERIODS.some((p) => day[p.id].feelings.length > 0);
  const hasNotes = (day) => PERIODS.some((p) => day[p.id].note.trim() !== '');

  // ---------- Google Drive sync (through your Apps Script) ----------
  class SyncError extends Error { constructor(code) { super(code); this.code = code; } }
  const ERRORS = {
    'wrong-passphrase': 'The passphrase does not match the one in your script.',
    'set-passphrase': 'Your script has no passphrase yet. Tap Copy script and paste it into Apps Script again.',
    'bad-request': 'Your script could not read what the app sent.',
    'not-json': 'Your script did not answer. Check that the URL ends with /exec and that Who has access is set to Anyone.',
    unreachable: 'Could not reach your script. Check the URL, and that Who has access is set to Anyone.',
    offline: 'You are offline. Everything is saved on this phone and will sync later.',
    timeout: 'Google took too long to answer. MYSELF will try again.'
  };
  const sync = { status: 'idle', error: '', busy: false, again: false, timer: 0, lastAttempt: 0 };
  const connected = () => !!(settings.url && settings.key);

  function queueSync(delay = 1500) {
    if (!connected()) { updateSyncUI(); return; }
    if (!sync.busy) sync.status = 'pending';
    updateSyncUI();
    clearTimeout(sync.timer);
    sync.timer = setTimeout(() => { runSync(); }, delay);
  }

  async function fetchWithTimeout(url, options, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      return await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function runSync(opts = {}) {
    if (!connected()) return { ok: false, code: 'off', message: 'Not connected.' };
    if (sync.busy) { sync.again = true; return { ok: false, code: 'busy', message: 'Syncing…' }; }
    clearTimeout(sync.timer);
    sync.busy = true;
    sync.status = 'syncing';
    sync.lastAttempt = Date.now();
    updateSyncUI();
    const days = {};
    (opts.all ? Object.keys(data.days) : Object.keys(dirty)).forEach((k) => { if (data.days[k]) days[k] = data.days[k]; });
    let result;
    try {
      if (navigator.onLine === false) throw new SyncError('offline');
      const body = JSON.stringify({ key: settings.key, action: 'sync', days, client: 'MYSELF ' + VERSION });
      // A plain text body keeps this a "simple" request, which Apps Script accepts from any site.
      const res = await fetchWithTimeout(settings.url, { method: 'POST', body, credentials: 'omit', redirect: 'follow' }, 30000);
      let json;
      try { json = JSON.parse(await res.text()); } catch (e) { throw new SyncError('not-json'); }
      if (!json || json.ok !== true) throw new SyncError((json && json.error) || 'not-json');
      Object.keys(days).forEach((k) => { if (dirty[k] === days[k].updated) delete dirty[k]; });
      const changed = mergeRemote(json.days || {});
      settings.lastSync = new Date().toISOString();
      if (json.file && json.file.url) settings.fileUrl = json.file.url;
      saveSettings();
      persist(true);
      sync.status = Object.keys(dirty).length ? 'pending' : 'ok';
      sync.error = '';
      if (changed) refreshAfterRemote();
      result = { ok: true, count: Object.keys(json.days || {}).length };
    } catch (err) {
      let code = 'unreachable';
      if (err instanceof SyncError) code = err.code;
      else if (err && err.name === 'AbortError') code = 'timeout';
      else if (navigator.onLine === false) code = 'offline';
      sync.status = code === 'offline' ? 'offline' : 'error';
      sync.error = code;
      result = { ok: false, code, message: ERRORS[code] || 'Something went wrong while syncing.' };
    } finally {
      sync.busy = false;
      updateSyncUI();
      if (sync.again) { sync.again = false; queueSync(400); } else if (sync.status === 'pending') queueSync(1500);
    }
    return result;
  }

  // Day by day, the newest change wins.
  function mergeRemote(remote) {
    let changed = false;
    Object.keys(remote).forEach((k) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      const theirs = normalizeDay(remote[k]);
      const ours = data.days[k] ? normalizeDay(data.days[k]) : null;
      if (ours && ours.updated >= theirs.updated) return;
      data.days[k] = theirs;
      delete dirty[k];
      changed = true;
    });
    return changed;
  }

  // When the app is closed, send anything not yet in Drive one last time.
  function flushOnHide() {
    persist(true);
    if (!connected() || !Object.keys(dirty).length) return;
    const days = {};
    Object.keys(dirty).forEach((k) => { if (data.days[k]) days[k] = data.days[k]; });
    const body = JSON.stringify({ key: settings.key, action: 'sync', days, client: 'MYSELF ' + VERSION });
    if (body.length > 60000) return;
    try { fetch(settings.url, { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(() => {}); } catch (e) { /* ignore */ }
  }

  function syncView() {
    if (!connected()) return { cls: 'warn', icon: ICONS.cloudOff, text: 'Connect Drive' };
    if (sync.status === 'syncing') return { cls: 'spin', icon: ICONS.sync, text: 'Saving…' };
    if (sync.status === 'pending') return { cls: '', icon: ICONS.sync, text: 'Saving…' };
    if (sync.status === 'offline') return { cls: '', icon: ICONS.cloudOff, text: 'Offline' };
    if (sync.status === 'error') return { cls: 'err', icon: ICONS.alert, text: 'Sync problem' };
    return { cls: 'ok', icon: ICONS.cloudCheck, text: 'Saved to Drive' };
  }
  function updateSyncUI() {
    const v = syncView();
    $$('.sync-btn').forEach((b) => {
      b.className = `sync-btn ${v.cls}`;
      b.innerHTML = `${svg(v.icon)}<span>${v.text}</span>`;
      b.setAttribute('aria-label', `${v.text}. Open settings`);
    });
    if (sheetOpen) renderStatusCard();
  }

  // ---------- Screen state ----------
  function periodForNow() {
    const h = new Date().getHours();
    const weekend = isWeekend(todayKey());
    if (h >= 4 && h < (weekend ? 13 : 11)) return 'morning';
    if (!weekend && h >= 11 && h < 17) return 'work';
    if (h >= 4 && h < 21) return 'afterWork';
    return 'night';
  }
  const start = fromKey(todayKey());
  const ui = {
    tab: 'today',
    date: todayKey(),
    open: periodForNow(),
    followToday: true,
    month: { y: start.getFullYear(), m: start.getMonth() },
    statsDay: null,
    statsPeriod: PERIODS.some((p) => p.id === settings.statsPeriod) ? settings.statsPeriod : 'morning'
  };
  let sheetOpen = false;
  let renderPending = false;

  const app = $('#app');
  app.innerHTML = `
    <main class="view" id="view"></main>
    <nav class="tabbar" aria-label="Tabs">
      <button class="tab" data-action="tab" data-tab="today">${svg(ICONS.today)}<span>Today</span></button>
      <button class="tab" data-action="tab" data-tab="stats">${svg(ICONS.stats)}<span>Stats</span></button>
    </nav>
    <div class="sheet-backdrop" data-action="close-settings" hidden></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
      <div class="sheet-head"><h2 id="settings-title">Settings</h2><button data-action="close-settings">Done</button></div>
      <div class="sheet-body" id="sheet-body"></div>
    </section>
    <div class="toast" role="status" aria-live="polite"></div>`;
  const view = $('#view');

  function render(opts = {}) {
    const y = window.scrollY;
    if (ui.tab === 'today') renderToday(); else renderStats();
    $$('.tab').forEach((t) => t.setAttribute('aria-current', t.dataset.tab === ui.tab ? 'page' : 'false'));
    if (opts.top) window.scrollTo(0, 0); else window.scrollTo(0, y);
    renderPending = false;
  }
  function refreshAfterRemote() {
    if (isTyping() || sheetOpen) { renderPending = true; return; }
    render();
  }

  const topbar = () => {
    const v = syncView();
    return `<div class="topbar"><span class="wordmark">MYSELF</span><button class="sync-btn ${v.cls}" data-action="open-settings" aria-label="${v.text}. Open settings">${svg(v.icon)}<span>${v.text}</span></button></div>`;
  };

  // ---------- Today ----------
  function renderToday() {
    const k = ui.date;
    const day = getDay(k);
    const d = fromKey(k);
    const tk = todayKey();
    const tDate = fromKey(tk);
    const isToday = k === tk;
    const isYesterday = k === keyOf(addDays(tDate, -1));
    const year = d.getFullYear() !== tDate.getFullYear() ? ` ${d.getFullYear()}` : '';
    const title = isToday ? 'Today' : isYesterday ? 'Yesterday' : WEEKDAYS[d.getDay()];
    const sub = `${isToday || isYesterday ? WEEKDAYS[d.getDay()] + ', ' : ''}${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
    view.innerHTML = `
      ${topbar()}
      <div class="title-row">
        <div><h1>${title}</h1><p class="subtitle">${sub}</p></div>
        ${isToday ? '' : '<button class="pill-btn" data-action="go-today">Today</button>'}
      </div>
      ${weekStrip(k)}
      ${connected() ? '' : `<button class="banner" data-action="open-settings">
        <span class="tile" style="background:${rgba('#FF9F0A', 0.18)};color:#FF9F0A">${svg(ICONS.cloudOff)}</span>
        <span class="t"><b>Connect Google Drive</b>Your log is saved on this phone. Connect Drive to keep a copy there.</span>
        ${svg(ICONS.right, 'chev')}</button>`}
      <div class="periods">${PERIODS.map((p) => periodCard(p, k, day)).join('')}</div>`;
    $$('textarea', view).forEach(autoGrow);
  }

  function weekStrip(k) {
    const tk = todayKey();
    const first = weekStart(fromKey(k));
    let cells = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(first, i);
      const dk = keyOf(d);
      const lv = data.days[dk] ? levelOf(allIds(getDay(dk))) : null;
      const label = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${dk === tk ? ', today' : ''}${lv ? ', ' + lv.name : ''}`;
      cells += `<button class="wd${dk === k ? ' sel' : ''}${dk === tk ? ' today' : ''}" data-action="pick-date" data-key="${dk}" aria-label="${label}" aria-pressed="${dk === k}"${dk > tk ? ' disabled' : ''}>
        <span class="wd-l">${'MTWTFSS'[i]}</span><span class="wd-n">${d.getDate()}</span><span class="wd-dot" style="background:${lv ? lv.color : 'transparent'}"></span></button>`;
    }
    const nextOff = keyOf(addDays(first, 7)) > tk;
    return `<div class="week">
      <button class="week-nav" data-action="week" data-step="-1" aria-label="Previous week">${svg(ICONS.left)}</button>
      <div class="week-days">${cells}</div>
      <button class="week-nav" data-action="week" data-step="1" aria-label="Next week"${nextOff ? ' disabled' : ''}>${svg(ICONS.right)}</button>
    </div>`;
  }

  function summaryFor(p, k, day) {
    const names = sortIds(day[p.id].feelings).map((id) => FEELING[id].label).join(', ');
    let text = names || (k === todayKey() ? 'Not logged yet' : 'Not logged');
    if (p.id === 'work') {
      const t = day.dayType || (isWeekend(k) ? null : 'office');
      text = `${t ? DAY_TYPES.find((x) => x.id === t).label : 'Weekend'} · ${text}`;
    }
    if (day[p.id].note.trim()) text += ' · Note';
    return text;
  }
  const levelTag = (ids) => {
    const lv = levelOf(ids);
    return `<span class="tag lv"${lv ? '' : ' hidden'}><i style="background:${lv ? lv.color : 'transparent'}"></i>${lv ? lv.name : ''}</span>`;
  };
  const feelingButton = (f, pid, on) => `<button class="feel${on ? ' on' : ''}" data-action="feeling" data-period="${pid}" data-feeling="${f.id}" aria-pressed="${on}" style="--c:${f.color};--tint:${rgba(f.color, 0.2)}">
      <span class="feel-c">${faceSvg(f, 1.7)}<span class="feel-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS.check}"/></svg></span></span>
      <span class="feel-l">${f.label}</span></button>`;

  function dayTypeControl(k, day) {
    const weekend = isWeekend(k);
    const current = day.dayType || (weekend ? null : 'office');
    return `<div class="stack-8"><p class="section-label">${weekend ? 'Weekend' : 'Work day'}</p>
      <div class="seg" role="group" aria-label="Work day type">${DAY_TYPES.map((t) => `<button data-action="day-type" data-type="${t.id}" aria-pressed="${current === t.id}">${t.label}</button>`).join('')}</div></div>`;
  }

  function periodCard(p, k, day) {
    const open = ui.open === p.id;
    return `<section class="card period${open ? ' open' : ''}" data-period="${p.id}">
      <button class="period-head" data-action="toggle-period" data-period="${p.id}" aria-expanded="${open}" aria-controls="body-${p.id}">
        <span class="tile" style="background:${rgba(p.color, 0.18)};color:${p.color}">${svg(p.icon)}</span>
        <span class="ph-text"><span class="ph-name">${p.name}</span><span class="ph-sum">${esc(summaryFor(p, k, day))}</span></span>
        ${levelTag(day[p.id].feelings)}
        ${svg(ICONS.right, 'chev')}
      </button>
      <div class="period-body" id="body-${p.id}"${open ? '' : ' inert'}><div class="period-clip"><div class="period-pad">
        ${p.id === 'work' ? dayTypeControl(k, day) : ''}
        <div class="feelings" role="group" aria-label="${p.name} feelings">${FEELINGS.map((f) => feelingButton(f, p.id, day[p.id].feelings.includes(f.id))).join('')}</div>
        <label class="notes"><span class="section-label">Notes</span><textarea data-period="${p.id}" rows="2" placeholder="Add a note…">${esc(day[p.id].note)}</textarea></label>
      </div></div></div>
    </section>`;
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(64, ta.scrollHeight) + 'px';
  }

  function togglePeriod(pid) {
    ui.open = ui.open === pid ? null : pid;
    $$('.period', view).forEach((el) => {
      const open = el.dataset.period === ui.open;
      el.classList.toggle('open', open);
      $('.period-head', el).setAttribute('aria-expanded', String(open));
      $('.period-body', el).inert = !open;
      if (open) $$('textarea', el).forEach(autoGrow);
    });
    if (!ui.open) return;
    const card = $(`.period[data-period="${ui.open}"]`, view);
    setTimeout(() => {
      const r = card.getBoundingClientRect();
      const limit = window.innerHeight - $('.tabbar').offsetHeight - 12;
      if (r.bottom > limit || r.top < 0) card.scrollIntoView({ behavior: 'smooth', block: r.height > limit ? 'start' : 'end' });
    }, 320);
  }

  function refreshHead(pid, k, day) {
    const card = $(`.period[data-period="${pid}"]`, view);
    if (!card) return;
    $('.ph-sum', card).textContent = summaryFor(PERIODS.find((x) => x.id === pid), k, day);
    $('.lv', card).outerHTML = levelTag(day[pid].feelings);
  }
  function refreshWeekDot(k, day) {
    const dot = $(`.wd[data-key="${k}"] .wd-dot`, view);
    const lv = levelOf(allIds(day));
    if (dot) dot.style.background = lv ? lv.color : 'transparent';
  }

  function toggleFeeling(pid, fid) {
    const k = ui.date;
    const day = changeDay(k, (d) => {
      const list = d[pid].feelings;
      const i = list.indexOf(fid);
      if (i >= 0) list.splice(i, 1); else list.push(fid);
    });
    const on = day[pid].feelings.includes(fid);
    const btn = $(`.feel[data-period="${pid}"][data-feeling="${fid}"]`, view);
    if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); }
    refreshHead(pid, k, day);
    refreshWeekDot(k, day);
  }

  function setDayType(type) {
    const k = ui.date;
    const day = changeDay(k, (d) => { d.dayType = d.dayType === type ? null : type; });
    const current = day.dayType || (isWeekend(k) ? null : 'office');
    $$('[data-action="day-type"]', view).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === current)));
    refreshHead('work', k, day);
  }

  function goToDate(k) {
    const tk = todayKey();
    if (k > tk) k = tk;
    if (k === ui.date) return;
    ui.date = k;
    if (k === tk) ui.open = periodForNow();
    render();
  }
  const shiftWeek = (n) => goToDate(keyOf(addDays(fromKey(ui.date), 7 * n)));

  // ---------- Stats ----------
  function renderStats() {
    const { y, m } = ui.month;
    const tk = todayKey();
    const tDate = fromKey(tk);
    const prefix = `${y}-${pad(m + 1)}-`;
    const count = new Date(y, m + 1, 0).getDate();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const period = ui.statsPeriod;
    const pInfo = PERIODS.find((p) => p.id === period);
    const days = [];
    for (let i = 1; i <= count; i++) {
      const k = prefix + pad(i);
      days.push({ k, n: i, day: data.days[k] ? getDay(k) : null, future: k > tk });
    }
    if (!ui.statsDay || !ui.statsDay.startsWith(prefix)) {
      const logged = days.filter((o) => o.day && !o.future && (hasFeelings(o.day) || hasNotes(o.day)));
      ui.statsDay = tk.startsWith(prefix) ? tk : (logged.length ? logged[logged.length - 1].k : null);
    }
    const loggedN = days.filter((o) => o.day && o.day[period].feelings.length).length;
    const isThisMonth = y === tDate.getFullYear() && m === tDate.getMonth();
    const cells = days.map((o, i) => {
      const lv = o.day ? levelOf(o.day[period].feelings) : null;
      const t = o.day ? o.day.dayType : null;
      const vacation = t === 'off' && !isWeekend(o.k);
      const mark = t === 'wfh' ? ICONS.house : vacation ? ICONS.sun : '';
      const cls = ['cal-d', lv ? 'painted' : '', o.future ? 'future' : '', o.k === tk ? 'today' : ''].filter(Boolean).join(' ');
      const style = `${i === 0 ? `grid-column:${lead + 1};` : ''}${lv ? `background:${lv.color};` : ''}`;
      const label = `${WEEKDAYS[fromKey(o.k).getDay()]} ${o.n} ${MONTHS[m]}${lv ? ', ' + lv.name : o.future ? '' : ', not logged'}${t === 'wfh' ? ', WFH' : vacation ? ', vacation or holiday' : ''}`;
      return `<button class="${cls}" data-action="stats-day" data-key="${o.k}" aria-pressed="${o.k === ui.statsDay}" aria-label="${label}"${o.future ? ' disabled' : ''}${style ? ` style="${style}"` : ''}>${o.n}${mark ? svg(mark, 'mk', 'stroke-width="2.8"') : ''}</button>`;
    }).join('');
    view.innerHTML = `
      ${topbar()}
      <h1>Stats</h1>
      <div class="stack-8"><p class="section-label">Show on calendar</p>
        <div class="seg equal" role="group" aria-label="Part of the day">${PERIODS.map((p) => `<button data-action="stats-period" data-period="${p.id}" aria-pressed="${p.id === period}">${p.name}</button>`).join('')}</div>
      </div>
      <section class="card pad stack-12">
        <div class="cal-head">
          <div><h2>${MONTHS[m]} ${y}</h2><p>${pInfo.name} logged on ${plural(loggedN, 'day')}</p></div>
          <div class="cal-nav">
            <button class="round-btn" data-action="month" data-step="-1" aria-label="Previous month">${svg(ICONS.left)}</button>
            <button class="round-btn" data-action="month" data-step="1" aria-label="Next month"${isThisMonth ? ' disabled' : ''}>${svg(ICONS.right)}</button>
          </div>
        </div>
        <div class="cal-week" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
        <div class="cal-grid">${cells}</div>
        <div class="legend">${LEVELS.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join('')}<span>${svg(ICONS.house, '', 'stroke-width="2.6"')}WFH</span><span>${svg(ICONS.sun, '', 'stroke-width="2.6"')}Vacation / holiday</span></div>
      </section>
      ${dayDetail(ui.statsDay)}
      ${workChart(days, m)}
      ${mostLogged(days, period, pInfo, m)}`;
  }

  function dayDetail(k) {
    if (!k) return '<section class="card pad"><p class="empty">Nothing logged this month yet.</p></section>';
    const day = getDay(k);
    const d = fromKey(k);
    const type = day.dayType ? DAY_TYPES.find((x) => x.id === day.dayType).label : (isWeekend(k) ? 'Weekend' : 'Office');
    const rows = PERIODS.map((p) => {
      const ids = sortIds(day[p.id].feelings);
      const lv = levelOf(ids);
      const note = day[p.id].note.trim();
      return `<div class="d-row">
        <div class="d-top"><span class="tile" style="background:${rgba(p.color, 0.18)};color:${p.color}">${svg(p.icon)}</span><span class="d-name">${p.name}</span>
          <span class="d-level"${lv ? '' : ' style="color:var(--text-2)"'}><i style="background:${lv ? lv.color : '#48484A'}"></i>${lv ? lv.name : 'Not logged'}</span></div>
        ${ids.length ? `<div class="chips">${ids.map((id) => `<span class="chip">${faceSvg(FEELING[id], 2)}${FEELING[id].label}</span>`).join('')}</div>` : ''}
        ${note ? `<p class="d-note">“${esc(note)}”</p>` : ''}
      </div>`;
    }).join('');
    return `<section class="card pad stack-14" aria-label="Selected day">
      <div class="detail-head"><h2>${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}</h2><span class="tag">${type}</span></div>
      <div class="band" aria-hidden="true">${PERIODS.map((p) => { const lv = levelOf(day[p.id].feelings); return `<span style="background:${lv ? lv.color : '#2C2C2E'}"></span>`; }).join('')}</div>
      ${rows}
      <button class="btn wide" data-action="edit-day" data-key="${k}">${k === todayKey() ? 'Log today' : 'Edit this day'}</button>
    </section>`;
  }

  function workChart(days, m) {
    const groups = [
      { id: 'office', name: 'Office', color: '#F2F2F7' },
      { id: 'wfh', name: 'WFH', color: '#64D2FF' },
      { id: 'off', name: 'Day off', color: '#BF5AF2' }
    ];
    const X = (i) => 44 + (i * 268) / 3;
    const Y = (v) => 12 + (2 - Math.max(-2, Math.min(2, v))) * 32;
    let lines = '';
    let dots = '';
    let legend = '';
    groups.forEach((g) => {
      const ds = days.filter((o) => o.day && !o.future && hasFeelings(o.day) && typeOf(o.k, o.day) === g.id);
      if (!ds.length) return;
      const pts = [];
      let after = null;
      PERIODS.forEach((p, i) => {
        const vals = ds.map((o) => o.day[p.id].feelings).filter((a) => a.length).map(avgScore);
        if (!vals.length) return;
        const v = vals.reduce((a, b) => a + b, 0) / vals.length;
        if (p.id === 'afterWork') after = v;
        pts.push([X(i).toFixed(1), Y(v).toFixed(1)]);
      });
      if (pts.length > 1) lines += `<polyline points="${pts.map((pt) => pt.join(',')).join(' ')}" fill="none" stroke="${g.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      dots += pts.map((pt) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="4.5" fill="${g.color}" stroke="#1C1C1E" stroke-width="2"/>`).join('');
      const lv = after === null ? null : levelFor(after);
      legend += `<div class="lg-row"><span class="lg-sw" style="background:${g.color}"></span><span class="lg-name">${g.name}</span><span class="lg-count">${plural(ds.length, 'day')}</span>
        <span class="lg-after">After Work <span class="tag"><i style="background:${lv ? lv.color : '#48484A'}"></i>${lv ? lv.name : 'n/a'}</span></span></div>`;
    });
    const head = `<div><h2>How work shapes your day</h2><p class="subtitle small">Average mood for each part of the day, ${MONTHS[m]}</p></div>`;
    if (!legend) return `<section class="card pad stack-12">${head}<p class="empty">Log a few days to see how work affects the rest of your day.</p></section>`;
    const xLabels = PERIODS.map((p, i) => `<text x="${X(i).toFixed(1)}" y="162" text-anchor="middle">${p.name}</text>`).join('');
    return `<section class="card pad stack-12">${head}
      <div class="chart"><svg viewBox="0 0 326 168" role="img" aria-label="Average mood for each part of the day on office days, WFH days and days off">
        <path d="M44 12H312M44 76H312M44 140H312" stroke="#3A3A3C" stroke-dasharray="3 4" fill="none"/>
        <text x="0" y="16">Great</text><text x="0" y="80">Fine</text><text x="0" y="144">Rough</text>${xLabels}
        ${lines}${dots}
      </svg></div>
      <div class="lg-rows">${legend}</div>
    </section>`;
  }

  function mostLogged(days, period, pInfo, m) {
    const counts = {};
    days.forEach((o) => { if (o.day) o.day[period].feelings.forEach((id) => { counts[id] = (counts[id] || 0) + 1; }); });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || FEELING[a].order - FEELING[b].order).slice(0, 5);
    const head = `<div><h2>Most logged</h2><p class="subtitle small">${pInfo.name}, ${MONTHS[m]}</p></div>`;
    if (!top.length) return `<section class="card pad stack-12">${head}<p class="empty">Nothing logged here yet.</p></section>`;
    const max = counts[top[0]];
    const rows = top.map((id) => {
      const f = FEELING[id];
      return `<div class="most-row">${faceSvg(f, 1.8)}<span class="most-name">${f.label}</span><span class="bar"><i style="width:${Math.round((counts[id] / max) * 100)}%;background:${f.color}"></i></span><span class="most-count">${plural(counts[id], 'day')}</span></div>`;
    }).join('');
    return `<section class="card pad stack-12">${head}<div class="most">${rows}</div></section>`;
  }

  function shiftMonth(step) {
    const t = fromKey(todayKey());
    let { y, m } = ui.month;
    m += step;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    if (y > t.getFullYear() || (y === t.getFullYear() && m > t.getMonth())) return;
    ui.month = { y, m };
    ui.statsDay = null;
    render();
  }

  // ---------- Settings ----------
  let scriptTemplate = '';
  function loadScriptTemplate() {
    if (scriptTemplate) return;
    fetch('apps-script/Code.gs')
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => { if (t.includes('const PASSPHRASE')) scriptTemplate = t; })
      .catch(() => {});
  }

  function timeAgo(iso) {
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 45) return 'just now';
    const mins = Math.round(s / 60);
    if (mins < 60) return `${plural(mins, 'minute')} ago`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${plural(h, 'hour')} ago`;
    const d = new Date(iso);
    return `on ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  function statusCard() {
    if (!connected()) {
      return `<div class="status-line"><span class="tile" style="background:${rgba('#FF9F0A', 0.18)};color:#FF9F0A">${svg(ICONS.cloudOff)}</span><div><b>Not connected</b><span>Your log is saved on this phone only.</span></div></div>`;
    }
    const v = syncView();
    const color = sync.status === 'error' ? '#FF6961' : sync.status === 'offline' ? '#98989F' : '#30D158';
    const title = sync.status === 'error' ? 'Sync problem' : sync.status === 'offline' ? 'Offline' : 'Connected';
    const detail = sync.status === 'error' ? (ERRORS[sync.error] || 'Something went wrong.')
      : sync.status === 'offline' ? ERRORS.offline
      : settings.lastSync ? `Last synced ${timeAgo(settings.lastSync)}` : 'Not synced yet';
    return `<div class="status-line"><span class="tile" style="background:${rgba(color, 0.18)};color:${color}">${svg(v.icon)}</span><div><b>${title}</b><span>${esc(detail)}</span></div></div>
      ${settings.fileUrl ? `<a class="btn wide" style="margin-top:12px" href="${esc(settings.fileUrl)}" target="_blank" rel="noopener">Open MYSELF-data.json</a>` : ''}`;
  }
  function renderStatusCard() { const el = $('#status-card'); if (el) el.innerHTML = statusCard(); }

  function renderSettings() {
    $('#sheet-body').innerHTML = `
      <div class="group"><p class="section-label">Google Drive</p><div class="card pad" id="status-card">${statusCard()}</div></div>
      <div class="group">
        <label class="field"><span class="section-label">Web app URL</span>
          <input id="set-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(settings.url)}"></label>
        <label class="field"><span class="section-label">Passphrase</span>
          <span class="pass"><input id="set-key" class="masked" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(settings.key)}"><button class="btn small" data-action="toggle-key" aria-pressed="false">Show</button></span></label>
        <div class="row"><button class="btn primary" data-action="connect">${connected() ? 'Save and sync' : 'Connect'}</button>${connected() ? '<button class="btn" data-action="sync-now">Sync now</button>' : ''}</div>
        <p class="msg" id="set-msg" role="status"></p>
      </div>
      <details class="how card pad"${connected() ? '' : ' open'}>
        <summary>How to connect Google Drive ${svg(ICONS.right)}</summary>
        <ol class="steps">
          <li>Tap <b>Copy script</b>. It copies a small Google script with your own passphrase already in it.<br><button class="btn small" data-action="copy-script">Copy script</button></li>
          <li>Open <a href="https://script.google.com/home" target="_blank" rel="noopener">script.google.com</a> and tap <b>New project</b>. On iPhone, tap <b>aA</b> in Safari and choose <b>Request Desktop Website</b> first.</li>
          <li>Select everything in the editor, paste, and tap <b>Save</b>.</li>
          <li>Tap <b>Deploy</b>, then <b>New deployment</b>, and choose <b>Web app</b>. Set <b>Who has access</b> to <b>Anyone</b> and tap <b>Deploy</b>. Allow access when Google asks. It warns that the app isn't verified because it's your own script: tap <b>Advanced</b>, then <b>Go to MYSELF</b>.</li>
          <li>Copy the <b>Web app URL</b>, paste it above and tap <b>Connect</b>.</li>
        </ol>
      </details>
      <div class="group">
        <p class="muted small">Your log stays on this phone and in one file in your Google Drive: My Drive › MYSELF › MYSELF-data.json. It isn't sent anywhere else.</p>
        <p class="muted small">MYSELF ${VERSION}</p>
      </div>`;
  }

  function setMsg(text, kind = '') {
    const el = $('#set-msg');
    if (el) { el.textContent = text; el.className = `msg ${kind}`; }
  }

  function openSettings() {
    sheetOpen = true;
    loadScriptTemplate();
    renderSettings();
    const sheet = $('.sheet');
    const back = $('.sheet-backdrop');
    sheet.hidden = false;
    back.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => { sheet.classList.add('show'); back.classList.add('show'); }));
  }
  function closeSettings() {
    sheetOpen = false;
    const sheet = $('.sheet');
    const back = $('.sheet-backdrop');
    if (isTyping()) document.activeElement.blur();
    sheet.classList.remove('show');
    back.classList.remove('show');
    document.body.style.overflow = '';
    setTimeout(() => { if (!sheetOpen) { sheet.hidden = true; back.hidden = true; } }, 360);
    render();
  }

  const URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
  async function connectDrive() {
    const url = $('#set-url').value.trim().replace(/\/+$/, '');
    const key = $('#set-key').value.trim();
    if (!URL_RE.test(url)) { setMsg('Paste the Web app URL from Apps Script. It starts with https://script.google.com/macros/s/ and ends with /exec.', 'error'); return; }
    if (!key) { setMsg('Enter the passphrase from your script, or tap Copy script to make one.', 'error'); return; }
    if (url !== settings.url || key !== settings.key) { settings.fileUrl = ''; settings.lastSync = ''; }
    settings.url = url;
    settings.key = key;
    saveSettings();
    setMsg('Connecting…');
    const r = await runSync({ all: true });
    renderSettings();
    $('#set-key').value = key;
    if (r.ok) { setMsg(`Connected. ${plural(r.count, 'day')} saved in your Drive file.`, 'ok'); toast('Connected to Google Drive'); } else setMsg(r.message, r.code === 'busy' ? '' : 'error');
  }

  async function syncNow() {
    setMsg('Syncing…');
    const r = await runSync({ all: true });
    renderStatusCard();
    if (r.ok) setMsg(`Synced. ${plural(r.count, 'day')} in your Drive file.`, 'ok');
    else setMsg(r.message, r.code === 'busy' ? '' : 'error');
  }

  function makePassphrase() {
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(14);
    crypto.getRandomValues(bytes);
    return 'myself-' + Array.from(bytes, (b) => abc[b % abc.length]).join('');
  }
  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    return Promise.resolve(legacyCopy(text));
  }
  function copyScript(btn) {
    const input = $('#set-key');
    let key = input.value.trim();
    if (!key) {
      key = makePassphrase();
      input.value = key;
    }
    if (!connected()) { settings.key = key; saveSettings(); }
    if (!scriptTemplate) { setMsg('Could not load the script. Check your connection and try again.', 'error'); loadScriptTemplate(); return; }
    const safe = key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const text = scriptTemplate.replace(/const PASSPHRASE = '[^']*';/, `const PASSPHRASE = '${safe}';`);
    copyText(text).then((ok) => {
      if (ok) { setMsg('Script copied, with your passphrase in it. Now open script.google.com.', 'ok'); toast('Script copied'); return; }
      setMsg('Could not copy by itself. Select all the text below and copy it.', 'error');
      const li = btn.closest('li');
      if (li && !$('.script-box', li)) li.insertAdjacentHTML('beforeend', `<textarea class="script-box" readonly rows="6">${esc(text)}</textarea>`);
    });
  }
  function toggleKey(btn) {
    const input = $('#set-key');
    const show = input.classList.contains('masked');
    input.classList.toggle('masked', !show);
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-pressed', String(show));
  }

  let toastTimer = 0;
  function toast(text) {
    const el = $('.toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- Events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    switch (el.dataset.action) {
      case 'tab':
        if (ui.tab !== el.dataset.tab) { ui.tab = el.dataset.tab; render({ top: true }); } else window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'toggle-period': togglePeriod(el.dataset.period); break;
      case 'feeling': toggleFeeling(el.dataset.period, el.dataset.feeling); break;
      case 'day-type': setDayType(el.dataset.type); break;
      case 'pick-date': goToDate(el.dataset.key); break;
      case 'week': shiftWeek(Number(el.dataset.step)); break;
      case 'go-today': goToDate(todayKey()); break;
      case 'open-settings': openSettings(); break;
      case 'close-settings': closeSettings(); break;
      case 'stats-period':
        ui.statsPeriod = el.dataset.period;
        settings.statsPeriod = ui.statsPeriod;
        saveSettings();
        render();
        break;
      case 'month': shiftMonth(Number(el.dataset.step)); break;
      case 'stats-day': ui.statsDay = el.dataset.key; render(); break;
      case 'edit-day':
        ui.tab = 'today';
        ui.date = el.dataset.key;
        ui.open = el.dataset.key === todayKey() ? periodForNow() : ui.statsPeriod;
        render({ top: true });
        break;
      case 'connect': connectDrive(); break;
      case 'sync-now': syncNow(); break;
      case 'copy-script': copyScript(el); break;
      case 'toggle-key': toggleKey(el); break;
      default: break;
    }
  });

  view.addEventListener('input', (e) => {
    const ta = e.target.closest('textarea[data-period]');
    if (!ta) return;
    autoGrow(ta);
    const pid = ta.dataset.period;
    const k = ui.date;
    const value = ta.value;
    const day = changeDay(k, (d) => { d[pid].note = value; });
    refreshHead(pid, k, day);
  });

  // Swipe the week strip to move a week back or forward.
  let swipe = null;
  view.addEventListener('touchstart', (e) => {
    if (!e.target.closest('.week-days')) return;
    const t = e.touches[0];
    swipe = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  view.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x;
    const dy = t.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftWeek(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Hide the tab bar while typing on a phone keyboard.
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  document.addEventListener('focusin', (e) => { if (coarse && e.target.matches('textarea, input')) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (isTyping()) return;
      document.body.classList.remove('typing');
      if (renderPending && !sheetOpen) render();
    }, 60);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      ui.followToday = ui.date === todayKey();
      flushOnHide();
      return;
    }
    const tk = todayKey();
    if (ui.followToday && ui.date !== tk) {
      ui.date = tk;
      ui.open = periodForNow();
      if (!isTyping()) render({ top: true });
    }
    if (connected() && Date.now() - sync.lastAttempt > 15000) runSync();
  });
  window.addEventListener('pagehide', flushOnHide);
  window.addEventListener('online', () => { if (connected()) runSync(); });
  window.addEventListener('offline', () => { if (connected() && !sync.busy) { sync.status = 'offline'; updateSyncUI(); } });

  // ---------- Start ----------
  render({ top: true });
  if (connected()) runSync();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
