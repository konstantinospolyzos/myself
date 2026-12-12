/* MYSELF: how you feel in the morning, at work, after work and at night.
   Everything is saved on the phone first, so the app works offline. With Google Drive connected, every
   change is also queued as an operation; a sync downloads the newest Drive file (if another device changed
   it), replays the queued changes on top and uploads the result, so two devices never overwrite each other.
   (The same way as GymBro, Glosor and the Savings Tracker.) */
import { CONFIG } from './config.js';
import { GoogleDrive, AuthError, NetworkError, lsGet, lsSet, lsDel, backupName } from './drive.js';

(() => {
  'use strict';

  const VERSION = '2.1';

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
    cloudUp: 'M12 13v8M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24M8 17l4-4 4 4',
    gear: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    link: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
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
  // Everything lives on the phone first, so MYSELF works offline. With Google Drive connected, each change
  // is also queued (meta.pending) as an operation, replayed by the next sync on the newest Drive file.
  const STORE = { data: 'myself.data', meta: 'myself.meta', base: 'myself.cloudCopy', settings: 'myself.settings' };
  const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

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
  /** A log from the phone, from Drive or from MYSELF 1.0, in today's shape */
  function normalizeData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const days = {};
    if (src.days && typeof src.days === 'object') Object.keys(src.days).forEach((k) => { if (DAY_KEY.test(k)) days[k] = normalizeDay(src.days[k]); });
    return { app: 'MYSELF', version: 1, updated: typeof src.updated === 'string' ? src.updated : '', days };
  }

  let data = normalizeData(lsGet(STORE.data));
  let base = (() => { const b = lsGet(STORE.base); return b ? normalizeData(b) : null; })();   // the file as last seen in Drive
  const BLANK_META = { connected: false, fileId: null, version: null, link: null, email: null, pending: [], lastSync: 0, adopting: false, lastBackup: 0, problem: null };
  const meta = Object.assign({}, BLANK_META, lsGet(STORE.meta, {}) || {});
  if (!Array.isArray(meta.pending)) meta.pending = [];
  const settings = Object.assign({ statsPeriod: 'morning' }, lsGet(STORE.settings, {}) || {});
  // MYSELF 1.0 synced through an Apps Script: its settings (and passphrase) aren't used any more
  const OLD_SETTINGS = ['url', 'key', 'lastSync', 'fileUrl'];
  if (OLD_SETTINGS.some((k) => k in settings)) {
    OLD_SETTINGS.forEach((k) => { delete settings[k]; });
    lsSet(STORE.settings, settings);
  }
  lsDel('myself.dirty');

  let saveTimer = 0;
  function persist(now) {
    clearTimeout(saveTimer);
    const write = () => {
      try {
        localStorage.setItem(STORE.data, JSON.stringify(data));
        localStorage.setItem(STORE.meta, JSON.stringify(meta));
      } catch (e) {
        toast('Could not save on this device');
      }
    };
    if (now) write(); else saveTimer = setTimeout(write, 200);
  }
  const saveBase = () => { if (base) lsSet(STORE.base, base); else lsDel(STORE.base); };
  const saveSettings = () => lsSet(STORE.settings, settings);

  const getDay = (k) => normalizeDay(data.days[k]);

  /** One change, as an operation: { type: 'feeling' | 'note' | 'dayType', day, at, ... }. Pure: returns new data. */
  function applyOp(d, op) {
    if (!op || !DAY_KEY.test(op.day)) return d;
    const day = normalizeDay(d.days[op.day]);
    const period = PERIODS.some((p) => p.id === op.period) ? op.period : null;
    if (op.type === 'feeling' && period && FEELING[op.feeling]) {
      const list = day[period].feelings.filter((id) => id !== op.feeling);
      if (op.on) list.push(op.feeling);
      day[period].feelings = list;
    } else if (op.type === 'note' && period && typeof op.note === 'string') {
      day[period].note = op.note;
    } else if (op.type === 'dayType' && (op.dayType === null || DAY_TYPES.some((t) => t.id === op.dayType))) {
      day.dayType = op.dayType;
    } else {
      return d;
    }
    day.updated = op.at || new Date().toISOString();
    return Object.assign({}, d, { days: Object.assign({}, d.days, { [op.day]: day }) });
  }

  function commit(op) {
    op.at = new Date().toISOString();
    data = applyOp(data, op);
    if (connected()) {
      const last = meta.pending[meta.pending.length - 1];
      // typing a note: only its newest text needs to reach Drive (but never change what a sync is sending)
      if (op.type === 'note' && last && last.type === 'note' && last.day === op.day && last.period === op.period && meta.pending.length > sync.inFlight) {
        meta.pending[meta.pending.length - 1] = op;
      } else {
        meta.pending.push(op);
      }
    }
    persist();
    setStatus();
    updateSyncUI();
    syncSoon();
    return getDay(op.day);
  }

  const sortIds = (ids) => ids.slice().sort((a, b) => FEELING[a].order - FEELING[b].order);
  const avgScore = (ids) => ids.reduce((s, id) => s + FEELING[id].score, 0) / ids.length;
  const levelFor = (v) => LEVELS.find((l) => v >= l.min);
  const levelOf = (ids) => (ids.length ? levelFor(avgScore(ids)) : null);
  const allIds = (day) => PERIODS.reduce((a, p) => a.concat(day[p.id].feelings), []);
  const typeOf = (k, day) => day.dayType || (isWeekend(k) ? 'off' : 'office');
  // On a day off (a weekend, unless it's marked Office or WFH, or a vacation day or holiday) the middle
  // two parts of the day are the afternoon and the evening. They're kept in the same two places as Work
  // and After Work, so changing a day's type never hides anything already logged.
  const OFF_PERIODS = {
    work: { name: 'Afternoon', color: '#FFD60A', icon: 'M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.95 12.65a4 4 0 0 0-5.93-4.13M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z' },
    afterWork: { name: 'Evening' }
  };
  const isDayOff = (k, day) => typeOf(k, day) === 'off';
  const periodsFor = (k, day) => (isDayOff(k, day) ? PERIODS.map((p) => (OFF_PERIODS[p.id] ? Object.assign({}, p, OFF_PERIODS[p.id]) : p)) : PERIODS);
  const periodOf = (pid, k, day) => periodsFor(k, day).find((p) => p.id === pid);
  const hasFeelings = (day) => PERIODS.some((p) => day[p.id].feelings.length > 0);
  const hasNotes = (day) => PERIODS.some((p) => day[p.id].note.trim() !== '');
  const dayHasContent = (day) => Boolean(day.dayType) || hasFeelings(day) || hasNotes(day);
  const loggedKeys = (d) => Object.keys(d.days).filter((k) => dayHasContent(d.days[k])).sort();
  const hasContent = (d) => loggedKeys(d).length > 0;
  function describeData(d) {
    const keys = loggedKeys(d);
    if (!keys.length) return 'nothing logged';
    const last = fromKey(keys[keys.length - 1]);
    return `${plural(keys.length, 'day')} logged, the latest on ${last.getDate()} ${MONTHS[last.getMonth()]} ${last.getFullYear()}`;
  }
  /** Both logs together: every day of each, and for a day both have, the newest change */
  function combine(mine, theirs) {
    const days = Object.assign({}, theirs.days);
    Object.keys(mine.days).forEach((k) => {
      if (!days[k] || String(mine.days[k].updated) > String(days[k].updated)) days[k] = mine.days[k];
    });
    return Object.assign({}, theirs, { days });
  }

  // ---------- Google Drive sync ----------
  const drive = CONFIG.googleClientId ? new GoogleDrive(CONFIG.googleClientId) : null;
  const sync = { state: 'local', text: '', busy: false, again: false, timer: 0, inFlight: 0, retryIn: 0, backingUp: false };
  let autoSignIn = true;                  // the first tap after Google's permission ran out signs in again, once
  const connected = () => Boolean(drive && meta.connected);
  const needsTap = () => connected() && drive.needsTap();
  const WEEK = 7 * 86400000;
  const BACKUPS_KEPT = 8;                 // a copy each week, keeping the last 8 (about two months)
  class ConnectCancelled extends Error {}
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function setStatus(state = null, text = '') {
    if (state) { sync.state = state; sync.text = text; return; }
    const n = meta.pending.length;
    let s;
    if (!connected()) s = ['local', 'Saved on this phone only'];
    else if (navigator.onLine === false) s = ['offline', n ? 'Offline · saved to Google Drive later' : 'Offline'];
    else if (drive.needsTap()) s = ['signin', n ? `${plural(n, 'change')} not in Google Drive yet · tap to save` : 'Tap to sync with Google Drive'];
    else if (n) s = ['pending', 'Saving to Google Drive…'];
    else s = ['synced', meta.lastSync ? `Saved to Google Drive · ${clock(meta.lastSync)}` : 'Google Drive'];
    sync.state = s[0];
    sync.text = s[1];
  }

  function syncSoon(ms = 1200) {
    if (!connected()) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(runSync, ms);
  }

  /** A tap that may sign in again (Google's permission lasts an hour). Resolves to an error message or ''. */
  function syncFromTap() {
    if (!connected()) return Promise.resolve('');
    if (!drive.needsTap()) return runSync().then(() => '');
    return drive.requestToken().then(() => runSync()).then(() => '').catch((err) => {
      setStatus();
      updateSyncUI();
      return err.message || 'Google sign-in didn\'t work. Try again.';
    });
  }

  async function runSync() {
    if (!connected()) return;
    if (sync.busy) { sync.again = true; return; }
    clearTimeout(sync.timer);
    if (navigator.onLine === false || drive.needsTap()) { setStatus(); updateSyncUI(); return; }
    sync.busy = true;
    const sending = meta.pending.length;
    sync.inFlight = sending;
    setStatus('syncing', 'Saving to Google Drive…');
    updateSyncUI();
    const before = JSON.stringify(data.days);
    const now = () => new Date().toISOString();
    let step = 'checking your account';
    try {
      if (!meta.email) {
        const me = await drive.about();
        meta.email = me.email;
        if (me.email) drive.setHint(me.email);
      }
      step = 'checking the file';
      let remote = meta.fileId ? await drive.getMeta(meta.fileId) : null;
      step = 'finding the file';
      if (!remote) remote = await drive.find();                       // by its tag; null if never made or deleted
      let result;
      if (!remote) {
        // no file in Drive yet: this phone's log becomes the file
        const stamped = Object.assign({}, data, { updated: now() });
        step = 'making the file';
        result = { data: stamped, meta: await drive.create(stamped) };
        meta.pending = meta.pending.slice(sending);
      } else if (meta.adopting) {
        // the first sync on this phone: Drive already has a file
        step = 'reading the file';
        const theirs = normalizeData(await drive.download(remote.id));
        const mine = data;
        let keep = 'cloud';
        if (hasContent(mine) && hasContent(theirs)) keep = await chooseLog(mine, theirs);
        else if (hasContent(mine)) keep = 'device';
        if (keep === 'cancel') throw new ConnectCancelled();
        if (keep === 'device' || keep === 'both') {
          const stamped = Object.assign({}, keep === 'both' ? combine(mine, theirs) : mine, { updated: now() });
          step = 'saving the file';
          result = { data: stamped, meta: await drive.upload(remote.id, stamped) };
        } else {
          result = { data: theirs, meta: remote };
        }
        meta.pending = meta.pending.slice(sending);
      } else {
        const unchanged = remote.id === meta.fileId && String(remote.version) === String(meta.version) && base;
        step = 'reading the file';
        const cloud = unchanged ? base : normalizeData(await drive.download(remote.id));   // another device saved: take theirs
        const ops = meta.pending.slice(0, sending);
        if (ops.length) {
          const merged = Object.assign({}, ops.reduce(applyOp, cloud), { updated: now() });     // my changes on top of theirs
          step = 'saving the file';
          result = { data: merged, meta: await drive.upload(remote.id, merged) };
        } else {
          result = { data: cloud, meta: remote };
        }
        meta.pending = meta.pending.slice(sending);                    // changes made during the sync stay queued
      }
      const later = meta.pending;
      meta.adopting = false;
      base = result.data;
      data = later.reduce(applyOp, result.data);
      meta.fileId = result.meta.id;
      meta.version = result.meta.version;
      meta.link = result.meta.link || meta.link;
      meta.lastSync = Date.now();
      meta.problem = null;
      sync.retryIn = 0;
      saveBase();
      persist(true);
      setStatus();
      if (later.length) sync.again = true;
      backupIfDue(result.data);
    } catch (err) {
      if (err instanceof ConnectCancelled) {
        disconnect();
      } else if (err instanceof AuthError) {
        setStatus();                                                   // no popup: the next tap signs in again
      } else {
        // what went wrong and where, for Settings
        meta.problem = { at: Date.now(), step, text: (err && err.message) || 'unknown' };
        persist(true);
        if (err instanceof NetworkError) {
          // no signal or a dropped connection: the changes wait on the phone and it tries again by itself
          sync.retryIn = Math.min((sync.retryIn || 3750) * 2, 300000);  // 7.5 s, doubling, at most 5 minutes
          setStatus('retry', 'Couldn\'t reach Google Drive · trying again');
        } else {
          setStatus('error', (err && err.message) || 'Couldn\'t reach Google Drive.');
        }
      }
    } finally {
      sync.busy = false;
      sync.inFlight = 0;
      updateSyncUI();
      if (JSON.stringify(data.days) !== before) refreshAfterRemote();
      if (sync.again) { sync.again = false; syncSoon(300); } else if (sync.state === 'retry') syncSoon(sync.retryIn);
    }
  }

  /** Back in the app, or the connection is back: sync if something waits, went wrong, or it's been a while */
  function syncIfStale() {
    if (!connected() || sync.busy) return;
    if (meta.pending.length || sync.state === 'retry' || sync.state === 'error' || Date.now() - (meta.lastSync || 0) > 60000) runSync();
  }

  /** Once a week, keep a copy of the Drive file next to it. Best effort: never blocks or breaks a sync. */
  async function backupIfDue(d) {
    if (!connected() || sync.backingUp || !hasContent(d) || Date.now() - (meta.lastBackup || 0) < WEEK) return;
    sync.backingUp = true;
    try {
      // another device may already have made this week's copy: one copy a week in total
      const existing = await drive.backups();
      const newest = existing.length ? Date.parse(existing[0].createdTime) : 0;
      if (Date.now() - newest < WEEK) { meta.lastBackup = newest; persist(true); return; }
      await drive.create(Object.assign({}, d, { exported: new Date().toISOString() }), { name: backupName(), kind: 'backup' });
      meta.lastBackup = Date.now();
      persist(true);
      for (const f of existing.slice(BACKUPS_KEPT - 1)) await drive.remove(f.id);   // the new one + the 7 newest
    } catch (e) {
      /* try again on the next sync */
    } finally {
      sync.backingUp = false;
    }
  }

  /** Straight from a tap: sign in, then find or make the Drive file */
  function connect() {
    if (!drive) return;
    setMsg('Connecting…');
    drive.requestToken().then(async () => {
      Object.assign(meta, BLANK_META, { connected: true, adopting: true, pending: [] });
      base = null;
      saveBase();
      persist(true);
      setStatus();
      await runSync();
      if (sheetOpen) renderSettings();
      if (!connected()) { setMsg('Not connected. Your log stays on this phone.'); return; }
      if (sync.state === 'error' || sync.state === 'retry') { setMsg(sync.text, 'error'); return; }
      setMsg('Connected. Your log is in Google Drive now.', 'ok');
      toast('Connected to Google Drive');
    }).catch((err) => setMsg(err.message, 'error'));
  }

  function disconnect() {
    if (drive) drive.signOut();
    clearTimeout(sync.timer);
    Object.assign(meta, BLANK_META, { pending: [] });
    base = null;
    saveBase();
    persist(true);
    setStatus();
    updateSyncUI();
  }

  function chooseLog(mine, theirs) {
    return ask({
      title: 'Which log do you want?',
      message: `Google Drive has ${describeData(theirs)}.\nThis phone has ${describeData(mine)}.\n\nCombine keeps every day of both. If both have the same day, the newest change wins.`,
      buttons: [
        { text: 'Combine both', value: 'both', style: 'bold' },
        { text: 'Use Google Drive\'s', value: 'cloud' },
        { text: 'Use this phone\'s (replaces Drive\'s)', value: 'device' },
        { text: 'Cancel', value: 'cancel' }
      ]
    });
  }

  const SYNC_VIEW = {
    local: { cls: 'warn', icon: ICONS.cloudOff, text: 'Connect Drive' },
    synced: { cls: 'ok', icon: ICONS.cloudCheck, text: 'Saved to Drive' },
    pending: { cls: '', icon: ICONS.sync, text: 'Saving…' },
    syncing: { cls: 'spin', icon: ICONS.sync, text: 'Saving…' },
    signin: { cls: 'warn', icon: ICONS.cloudUp, text: 'Tap to sync' },
    offline: { cls: '', icon: ICONS.cloudOff, text: 'Offline' },
    retry: { cls: '', icon: ICONS.cloudOff, text: 'Trying again…' },
    error: { cls: 'err', icon: ICONS.alert, text: 'Sync problem' }
  };
  const syncView = () => SYNC_VIEW[sync.state] || SYNC_VIEW.local;
  const syncLabel = () => (connected() ? sync.text : drive ? 'Connect Google Drive' : 'Saved on this phone only');
  function updateSyncUI() {
    const v = syncView();
    $$('.sync-btn').forEach((b) => {
      b.className = `sync-btn ${v.cls}`;
      b.innerHTML = `${svg(v.icon)}<span>${v.text}</span>`;
      b.setAttribute('aria-label', syncLabel());
    });
    if (!needsTap()) autoSignIn = true;
    if (sheetOpen) renderStatusCard();
  }

  // ---------- Screen state ----------
  function periodForNow() {
    const h = new Date().getHours();
    const k = todayKey();
    if (h >= 4 && h < (isDayOff(k, getDay(k)) ? 12 : 11)) return 'morning';
    if (h >= 4 && h < 17) return 'work';               // Work, or the afternoon on a day off
    if (h >= 4 && h < 21) return 'afterWork';          // After Work, or the evening on a day off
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
    return `<div class="topbar"><span class="wordmark">MYSELF</span><div class="top-actions">
      <button class="sync-btn ${v.cls}" data-action="sync-tap" aria-label="${esc(syncLabel())}">${svg(v.icon)}<span>${v.text}</span></button>
      <button class="icon-btn" data-action="open-settings" aria-label="Settings">${svg(ICONS.gear)}</button></div></div>`;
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
      ${connected() || !drive ? '' : `<button class="banner" data-action="open-settings">
        <span class="tile" style="background:${rgba('#FF9F0A', 0.18)};color:#FF9F0A">${svg(ICONS.cloudOff)}</span>
        <span class="t"><b>Connect Google Drive</b>Your log is saved on this phone. Connect Google Drive to have it on your computer too.</span>
        ${svg(ICONS.right, 'chev')}</button>`}
      <div class="periods">${periodsFor(k, day).map((p) => periodCard(p, k, day)).join('')}</div>`;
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
      if (t) text = `${DAY_TYPES.find((x) => x.id === t).label} · ${text}`;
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
    $('.ph-sum', card).textContent = summaryFor(periodOf(pid, k, day), k, day);
    $('.lv', card).outerHTML = levelTag(day[pid].feelings);
  }
  /** Work and After Work, or Afternoon and Evening: after the day's type changed */
  function refreshNames(k, day) {
    periodsFor(k, day).forEach((p) => {
      const card = $(`.period[data-period="${p.id}"]`, view);
      if (!card) return;
      $('.ph-name', card).textContent = p.name;
      const tile = $('.period-head .tile', card);
      tile.style.background = rgba(p.color, 0.18);
      tile.style.color = p.color;
      tile.innerHTML = svg(p.icon);
      $('.feelings', card).setAttribute('aria-label', `${p.name} feelings`);
    });
  }
  function refreshWeekDot(k, day) {
    const dot = $(`.wd[data-key="${k}"] .wd-dot`, view);
    const lv = levelOf(allIds(day));
    if (dot) dot.style.background = lv ? lv.color : 'transparent';
  }

  function toggleFeeling(pid, fid) {
    const k = ui.date;
    const day = commit({ type: 'feeling', day: k, period: pid, feeling: fid, on: !getDay(k)[pid].feelings.includes(fid) });
    const on = day[pid].feelings.includes(fid);
    const btn = $(`.feel[data-period="${pid}"][data-feeling="${fid}"]`, view);
    if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); }
    refreshHead(pid, k, day);
    refreshWeekDot(k, day);
  }

  function setDayType(type) {
    const k = ui.date;
    const day = commit({ type: 'dayType', day: k, dayType: getDay(k).dayType === type ? null : type });
    const current = day.dayType || (isWeekend(k) ? null : 'office');
    $$('[data-action="day-type"]', view).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === current)));
    refreshNames(k, day);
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
        ${OFF_PERIODS[period] ? `<p class="cal-note">On days off, ${pInfo.name} shows the ${OFF_PERIODS[period].name.toLowerCase()}.</p>` : ''}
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
    const rows = periodsFor(k, day).map((p) => {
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
    let offShown = false;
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
      if (g.id === 'off') offShown = true;
      if (pts.length > 1) lines += `<polyline points="${pts.map((pt) => pt.join(',')).join(' ')}" fill="none" stroke="${g.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      dots += pts.map((pt) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="4.5" fill="${g.color}" stroke="#1C1C1E" stroke-width="2"/>`).join('');
      const lv = after === null ? null : levelFor(after);
      legend += `<div class="lg-row"><span class="lg-sw" style="background:${g.color}"></span><span class="lg-name">${g.name}</span><span class="lg-count">${plural(ds.length, 'day')}</span>
        <span class="lg-after">${g.id === 'off' ? 'Evening' : 'After Work'} <span class="tag"><i style="background:${lv ? lv.color : '#48484A'}"></i>${lv ? lv.name : 'n/a'}</span></span></div>`;
    });
    const head = `<div><h2>How work shapes your day</h2><p class="subtitle small">Average mood for each part of the day, ${MONTHS[m]}</p></div>`;
    if (!legend) return `<section class="card pad stack-12">${head}<p class="empty">Log a few days to see how work affects the rest of your day.</p></section>`;
    // on days off, the middle two are the afternoon and the evening: named under them, in the day-off colour
    const off = groups.find((g) => g.id === 'off');
    const xLabels = PERIODS.map((p, i) => {
      const x = X(i).toFixed(1);
      const sub = offShown && OFF_PERIODS[p.id] ? `<text x="${x}" y="176" text-anchor="middle" style="fill:${off.color}">${OFF_PERIODS[p.id].name}</text>` : '';
      return `<text x="${x}" y="162" text-anchor="middle">${p.name}</text>${sub}`;
    }).join('');
    return `<section class="card pad stack-12">${head}
      <div class="chart"><svg viewBox="0 0 326 ${offShown ? 180 : 168}" role="img" aria-label="Average mood for each part of the day on office days, WFH days and days off (on days off: morning, afternoon, evening and night)">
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
    const also = OFF_PERIODS[period] ? ` (the ${OFF_PERIODS[period].name.toLowerCase()} on days off)` : '';
    const head = `<div><h2>Most logged</h2><p class="subtitle small">${pInfo.name}${also}, ${MONTHS[m]}</p></div>`;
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
  function timeAgo(t) {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 45) return 'just now';
    const mins = Math.round(s / 60);
    if (mins < 60) return `${plural(mins, 'minute')} ago`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${plural(h, 'hour')} ago`;
    const d = new Date(t);
    return `on ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }
  const dayText = (t) => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

  function statusCard() {
    if (!connected()) {
      return `<div class="status-line"><span class="tile" style="background:${rgba('#FF9F0A', 0.18)};color:#FF9F0A">${svg(ICONS.cloudOff)}</span><div><b>Not connected</b><span>Your log is saved on this phone only.</span></div></div>`;
    }
    const v = syncView();
    const color = sync.state === 'error' ? '#FF6961' : sync.state === 'signin' ? '#FF9F0A' : ['offline', 'retry'].includes(sync.state) ? '#98989F' : '#30D158';
    const problem = meta.problem && ['error', 'retry'].includes(sync.state)
      ? `<div class="info-row"><span>What went wrong</span><span>${esc(`${clock(meta.problem.at)} · ${meta.problem.step}: ${meta.problem.text}`)}</span></div>` : '';
    return `<div class="status-line"><span class="tile" style="background:${rgba(color, 0.18)};color:${color}">${svg(v.icon)}</span><div><b>Google Drive</b><span>${esc(meta.email || 'Signed in')}</span></div></div>
      <div class="info-rows">
        <div class="info-row"><span>File</span><span>${esc(drive.where)}</span></div>
        <div class="info-row"><span>Status</span><span>${esc(sync.text)}</span></div>
        ${meta.lastSync ? `<div class="info-row"><span>Last synced</span><span>${timeAgo(meta.lastSync)}</span></div>` : ''}
        ${problem}
      </div>`;
  }
  function renderStatusCard() { const el = $('#status-card'); if (el) el.innerHTML = statusCard(); }

  function renderSettings() {
    const body = $('#sheet-body');
    if (!drive) {
      body.innerHTML = `<div class="group"><p class="section-label">Google Drive</p><div class="card pad">${statusCard()}</div></div>
        <p class="muted small">MYSELF ${VERSION}</p>`;
      return;
    }
    const top = connected()
      ? `<div class="group">
          <div class="row"><button class="btn primary" data-action="sync-now">${svg(ICONS.sync)}Sync now</button></div>
          ${meta.link ? `<a class="btn wide" href="${esc(meta.link)}" target="_blank" rel="noopener">${svg(ICONS.link)}Open the file in Google Drive</a>` : ''}
          <p class="msg" id="set-msg" role="status"></p>
          <p class="muted small">Your log is one file in your own Google Drive, the same on every phone or computer that opens MYSELF with your Google account. Google Drive also keeps a copy each week next to the file (the last 8)${meta.lastBackup ? `, the latest from ${dayText(meta.lastBackup)}` : ''}.</p>
        </div>
        <div class="group"><button class="btn wide danger" data-action="disconnect">Stop using Google Drive</button></div>`
      : `<div class="group">
          <button class="btn primary wide" data-action="connect">Continue with Google</button>
          <p class="msg" id="set-msg" role="status"></p>
          <p class="muted small">Choose your Google account. If Google asks, tick the box that lets MYSELF use its own files in your Google Drive.</p>
          <p class="muted small">It's the same Google sign-in as your Savings Tracker, GymBro and Glosor. MYSELF only sees the files these apps made, never the rest of your Drive. Your log goes in ${esc(drive.where)}.</p>
        </div>`;
    body.innerHTML = `
      <div class="group"><p class="section-label">Google Drive</p><div class="card pad" id="status-card">${statusCard()}</div></div>
      ${top}
      <div class="group">
        <p class="muted small">Everything is saved on this phone first, so MYSELF works without a connection${connected() ? ' and saves to Google Drive when it can' : ''}. Google's sign-in lasts about an hour: after that, your first tap in MYSELF signs in again (a Google window may flash for a second).</p>
        <p class="muted small">MYSELF ${VERSION}</p>
      </div>`;
  }

  function setMsg(text, kind = '') {
    const el = $('#set-msg');
    if (el) { el.textContent = text; el.className = `msg ${kind}`; }
  }

  function openSettings() {
    sheetOpen = true;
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

  async function confirmDisconnect() {
    const ok = await ask({
      title: 'Stop using Google Drive?',
      message: 'Your log stays on this phone, and the file in Google Drive isn\'t deleted. You can connect again later.',
      buttons: [{ text: 'Stop', value: true, style: 'destructive' }, { text: 'Cancel', value: false, style: 'bold' }]
    });
    if (!ok) return;
    disconnect();
    renderSettings();
    toast('Now saving on this phone only');
  }

  // ---------- Dialog ----------
  let dialogOpen = false;
  /** An iOS-style alert. Resolves to the value of the button tapped. */
  function ask({ title, message, buttons }) {
    return new Promise((resolve) => {
      dialogOpen = true;
      if (isTyping()) document.activeElement.blur();
      const wrap = document.createElement('div');
      wrap.className = 'alert-wrap';
      wrap.innerHTML = `<div class="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-t" aria-describedby="alert-m">
        <div class="alert-text"><h3 id="alert-t">${esc(title)}</h3><p id="alert-m">${esc(message)}</p></div>
        <div class="alert-buttons">${buttons.map((b, i) => `<button data-i="${i}" class="${b.style || ''}">${esc(b.text)}</button>`).join('')}</div></div>`;
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-i]');
        if (!btn) return;
        e.stopPropagation();
        wrap.classList.remove('show');
        dialogOpen = false;
        setTimeout(() => wrap.remove(), 200);
        resolve(buttons[Number(btn.dataset.i)].value);
      });
      document.body.appendChild(wrap);
      requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('show')));
    });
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
      case 'sync-tap':
        if (!connected()) { openSettings(); break; }
        syncFromTap().then((msg) => toast(msg || sync.text));
        break;
      case 'connect': connect(); break;
      case 'sync-now':
        setMsg('Syncing…');
        syncFromTap().then((msg) => {
          if (msg) setMsg(msg, 'error');
          else if (sync.state === 'error' || sync.state === 'retry') setMsg(sync.text, 'error');
          else setMsg(sync.state === 'synced' ? 'Synced.' : sync.text, sync.state === 'synced' ? 'ok' : '');
        });
        break;
      case 'disconnect': confirmDisconnect(); break;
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
    const day = commit({ type: 'note', day: k, period: pid, note: value });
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

  // Google's permission runs out after about an hour, and its sign-in window may only open from a tap. So
  // when it has, the first tap anywhere signs in again and syncs, once (not taps on fields, the settings
  // sheet or a dialog). If that doesn't work, the sync button at the top is there.
  let touchAt = null;
  function signInOnTap(ev) {
    if (!autoSignIn || !needsTap() || navigator.onLine === false || !drive.tapReady) return;
    if (ev.target.closest && ev.target.closest('.sync-btn, input, textarea, select, .sheet, .sheet-backdrop, .alert-wrap')) return;
    autoSignIn = false;
    syncFromTap().then((msg) => { if (needsTap() && /blocked/.test(msg || '')) autoSignIn = true; });
  }
  document.addEventListener('touchstart', (ev) => { const t = ev.touches[0]; touchAt = t ? [t.clientX, t.clientY] : null; }, { capture: true, passive: true });
  document.addEventListener('touchend', (ev) => {
    const t = ev.changedTouches[0];
    if (t && touchAt && Math.hypot(t.clientX - touchAt[0], t.clientY - touchAt[1]) < 10) signInOnTap(ev);
  }, true);
  document.addEventListener('click', signInOnTap, true);

  // New versions: the service worker installs them in the background; MYSELF switches at a quiet moment.
  const canUseSW = 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
  const hadController = canUseSW && Boolean(navigator.serviceWorker.controller);
  let swReg = null;
  let updateReady = false;
  function reloadIfQuiet() {
    if (!updateReady || isTyping() || sheetOpen || dialogOpen || document.visibilityState !== 'visible') return;
    persist(true);
    location.reload();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      ui.followToday = ui.date === todayKey();
      persist(true);
      // the app is being put away: send what's waiting now (if iOS cuts it off, it's sent next time)
      if (connected() && meta.pending.length && drive.tokenValid()) runSync();
      return;
    }
    autoSignIn = true;
    const tk = todayKey();
    if (ui.followToday && ui.date !== tk) {
      ui.date = tk;
      ui.open = periodForNow();
      if (!isTyping()) render({ top: true });
    }
    setStatus();
    updateSyncUI();
    syncIfStale();
    if (swReg) swReg.update().catch(() => {});
    reloadIfQuiet();
  });
  window.addEventListener('pagehide', () => persist(true));
  window.addEventListener('online', () => {
    if (drive) drive.warmUp();
    if (!sync.busy) { setStatus(); updateSyncUI(); }
    syncIfStale();
  });
  window.addEventListener('offline', () => { if (!sync.busy) { setStatus(); updateSyncUI(); } });

  // ---------- Start ----------
  setStatus();
  render({ top: true });
  if (drive) drive.warmUp();
  if (connected()) runSync();
  if (canUseSW) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) { updateReady = true; reloadIfQuiet(); } });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => { swReg = reg; }).catch(() => {});
      // MYSELF 1.0's offline copy (its worker can re-make it just before 2.0 takes over)
      if (window.caches) caches.delete('myself-v1').catch(() => {});
    });
  }
})();
