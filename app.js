/* MYSELF: how you feel in the morning, at work, after work and at night.
   Everything is saved on the phone first, so the app works offline. With Google Drive connected, every
   change is also queued as an operation; a sync downloads the newest Drive file (if another device changed
   it), replays the queued changes on top and uploads the result, so two devices never overwrite each other.
   (The same way as GymBro, Glosor and the Savings Tracker.) */
import { CONFIG } from './config.js';
import { GoogleDrive, AuthError, NetworkError, lsGet, lsSet, lsDel, backupName } from './drive.js';
import { lockOn, canLock, setUpLock, unlock, turnOffLock } from './lock.js';
import { CLAUDE_MODELS, modelName, claudeConfig, saveClaudeConfig, removeClaudeKey, savedReport, saveReport, askClaude, parseReport } from './claude.js';

(() => {
  'use strict';

  const VERSION = '3.0';

  // ---------- What you can log ----------
  const FACE = 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z';
  // "only": shown in that part of the day only, above the others; "group": only one of the group at a time
  const FEELINGS = [
    { id: 'rested', label: 'Well rested', color: '#64D2FF', score: 1, only: 'morning', group: 'sleep', d: FACE + 'M10 10a1 1 0 1 1-2 0 1 1 0 1 1 2 0M16 10a1 1 0 1 1-2 0 1 1 0 1 1 2 0M8.5 14a4 4 0 0 0 7 0M20.5 1v3.4M18.8 2.7h3.4' },
    { id: 'slept-badly', label: 'Slept badly', color: '#7D7AFF', score: -1, only: 'morning', group: 'sleep', d: FACE + 'M7.6 10.2h2.8M13.6 10.2h2.8M8.2 12.2q.9.5 1.8 0M14 12.2q.9.5 1.8 0M9 15.8q1.5-1.2 3 0t3 0M22 3.6a2.3 2.3 0 1 1-2.5-2.5 1.8 1.8 0 0 0 2.5 2.5Z' },
    { id: 'excited', label: 'Excited', color: '#FFD60A', score: 2, d: FACE + 'M7.8 10.2q1.2-1.6 2.4 0M13.8 10.2q1.2-1.6 2.4 0M7.5 13.5h9a4.5 4.5 0 0 1-9 0Z' },
    { id: 'happy', label: 'Happy', color: '#30D158', score: 1.2, d: FACE + 'M9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0' },
    { id: 'relaxed', label: 'Relaxed', color: '#9AA8FF', score: 1, d: FACE + 'M7.8 9.8q1.2 1.3 2.4 0M13.8 9.8q1.2 1.3 2.4 0M9.2 14.6q2.8 2 5.6 0' },
    { id: 'ok', label: 'OK', color: '#66D4CF', score: 0.3, d: FACE + 'M9 10h.01M15 10h.01M9 15h6' },
    { id: 'mentally-tired', label: 'Mentally tired', color: '#B39DDB', score: -0.9, only: 'afterWork', d: FACE + 'M7.6 9.9l2.8.7M16.4 9.9l-2.8.7M9 15.8q1.5-1.2 3 0t3 0M20.5 1.2c-1.6 0-1.6 1.9 0 1.9s1.6 1.9 0 1.9' },
    { id: 'tired', label: 'Tired', color: '#D4A373', score: -0.7, d: FACE + 'M7.6 10.6h2.8M13.6 10.6h2.8M13.1 16.2a1.1 1.3 0 1 1-2.2 0 1.1 1.3 0 1 1 2.2 0M19 1.5h3l-3 3h3' },
    { id: 'sad', label: 'Sad', color: '#5AC8FA', score: -1, d: FACE + 'M7.6 8.8 10 7.8M14 7.8l2.4 1M9 11.2h.01M15 11.2h.01M9 16.5a3.5 3.5 0 0 1 6 0' },
    { id: 'frustrated', label: 'Frustrated', color: '#FF453A', score: -1.3, d: FACE + 'M7.6 8 10 9.2M14 9.2l2.4-1.2M9 11.6h.01M15 11.6h.01M8.8 16.2l1.6-1 1.6 1 1.6-1 1.6 1' },
    { id: 'light-stress', label: 'Light stress', color: '#FFB340', score: -0.5, d: FACE + 'M9 10h.01M15 10h.01M8.5 15.5q1.75-1.5 3.5 0t3.5 0' },
    { id: 'stressed', label: 'Stressed', color: '#FF9A36', score: -1, d: FACE + 'M7.8 9l2.2-.8M16.2 9l-2.2-.8M9 11.2h.01M15 11.2h.01M8.4 16q1.2-1.2 2.4 0t2.4 0 2.4 0M19.6 1.4c-.9 1.3-1.4 2-1.4 2.6a1.4 1.4 0 0 0 2.8 0c0-.6-.5-1.3-1.4-2.6Z' },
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
    { id: 'off', label: 'Day off' },
    { id: 'sick', label: 'Sick' }
  ];
  const WORK_TYPES = ['office', 'wfh'];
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
    check: 'M5 12.5 9.5 17 19 7.5',
    thermo: 'M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z',
    notes: 'M2 6h4M2 10h4M2 14h4M2 18h4M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM9.5 8h5M9.5 12H16M9.5 16H14',
    search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    x: 'M18 6 6 18M6 6l12 12',
    lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
    spark: 'M12 3c.4 3.9 2.1 6.6 6 7-3.9.4-5.6 3.1-6 7-.4-3.9-2.1-6.6-6-7 3.9-.4 5.6-3.1 6-7ZM19 15c.2 1.6.9 2.6 2.5 2.8-1.6.2-2.3 1.2-2.5 2.8-.2-1.6-.9-2.6-2.5-2.8 1.6-.2 2.3-1.2 2.5-2.8Z',
    faceId: 'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M12 9v3h-1'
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

  // Swedish public holidays, plus Christmas Eve, Midsummer Eve and New Year's Eve: days off by themselves
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  }
  const holidayCache = {};
  function holidaysOf(y) {
    if (holidayCache[y]) return holidayCache[y];
    const out = {};
    const add = (d, name) => { out[keyOf(d)] = name; };
    const firstFrom = (month, day, weekday) => { for (let i = 0; i < 7; i++) { const d = new Date(y, month, day + i); if (d.getDay() === weekday) return d; } return null; };
    const e = easter(y);
    add(new Date(y, 0, 1), 'New Year\'s Day');
    add(new Date(y, 0, 6), 'Epiphany');
    add(addDays(e, -2), 'Good Friday');
    add(e, 'Easter Sunday');
    add(addDays(e, 1), 'Easter Monday');
    add(new Date(y, 4, 1), 'May Day');
    add(addDays(e, 39), 'Ascension Day');
    add(addDays(e, 49), 'Whit Sunday');
    add(new Date(y, 5, 6), 'National Day');
    const midsummerEve = firstFrom(5, 19, 5);           // the Friday from 19 to 25 June
    add(midsummerEve, 'Midsummer Eve');
    add(addDays(midsummerEve, 1), 'Midsummer Day');
    add(firstFrom(9, 31, 6), 'All Saints\' Day');      // the Saturday from 31 October to 6 November
    add(new Date(y, 11, 24), 'Christmas Eve');
    add(new Date(y, 11, 25), 'Christmas Day');
    add(new Date(y, 11, 26), 'Boxing Day');
    add(new Date(y, 11, 31), 'New Year\'s Eve');
    holidayCache[y] = out;
    return out;
  }
  const holidayName = (k) => holidaysOf(Number(k.slice(0, 4)))[k] || null;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const svg = (d, cls = '', extra = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra ? ' ' + extra : ''}><path d="${d}"/></svg>`;
  const faceSvg = (f, width) => `<svg viewBox="0 0 24 24" fill="none" stroke="${f.color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${f.d}"/></svg>`;
  const isTyping = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT'); };

  // ---------- Saved data ----------
  // Everything lives on the phone first, so MYSELF works offline. With Google Drive connected, each change
  // is also queued (meta.pending) as an operation, replayed by the next sync on the newest Drive file.
  // (the copy of the Drive file is kept under a new name in 2.3: one written by an older version could miss
  // the newer kinds of entries, so 2.3 reads the file once again instead of trusting it)
  const STORE = { data: 'myself.data', meta: 'myself.meta', base: 'myself.cloudCopy2', settings: 'myself.settings' };
  const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

  // Nothing is ever dropped: a feeling or day type this version doesn't know (from a newer MYSELF on another
  // device) and any extra fields are kept as they are, so an older copy of the app never deletes them.
  // Unknown feelings wait in "other" next to "feelings"; a version that knows them moves them back.
  function normalizeDay(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const day = Object.assign({}, src, {
      dayType: typeof src.dayType === 'string' && src.dayType ? src.dayType : null,
      updated: typeof src.updated === 'string' ? src.updated : ''
    });
    PERIODS.forEach((p) => {
      const e = src[p.id] && typeof src[p.id] === 'object' ? src[p.id] : {};
      const ids = [];
      const other = [];
      [].concat(Array.isArray(e.feelings) ? e.feelings : [], Array.isArray(e.other) ? e.other : []).forEach((id) => {
        if (typeof id !== 'string') return;
        const real = FEELING[id] ? id : ALIASES[id];
        if (real) { if (!ids.includes(real)) ids.push(real); } else if (!other.includes(id)) other.push(id);
      });
      const part = Object.assign({}, e, { feelings: ids, note: typeof e.note === 'string' ? e.note : '' });
      if (other.length) part.other = other; else delete part.other;
      day[p.id] = part;
    });
    return day;
  }
  /** Settings that belong with the log (so every device agrees): the usual WFH days. Each rule counts from
   *  its date on ('' = from the start), so changing them later doesn't change earlier days. */
  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const byFrom = {};
    (Array.isArray(src.wfh) ? src.wfh : []).forEach((r) => {
      if (!r || typeof r !== 'object' || typeof r.from !== 'string' || !(r.from === '' || DAY_KEY.test(r.from))) return;
      const days = Array.from(new Set((Array.isArray(r.days) ? r.days : []).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5))).sort();
      byFrom[r.from] = { from: r.from, days, set: typeof r.set === 'string' ? r.set : '' };
    });
    const wfh = Object.keys(byFrom).sort().map((f) => byFrom[f]);
    return Object.assign({}, src, { wfh });
  }
  /** A log from the phone, from Drive or from an older MYSELF, in today's shape */
  function normalizeData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const days = {};
    if (src.days && typeof src.days === 'object') Object.keys(src.days).forEach((k) => { if (DAY_KEY.test(k)) days[k] = normalizeDay(src.days[k]); });
    return Object.assign({}, src, { app: 'MYSELF', version: 1, updated: typeof src.updated === 'string' ? src.updated : '', prefs: normalizePrefs(src.prefs), days });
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
  lsDel('myself.cloudCopy');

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

  /** One change, as an operation: { type: 'feeling' | 'note' | 'dayType', day, at, ... } or
   *  { type: 'wfhDays', from, days, set, at }. Pure: returns new data. */
  function applyOp(d, op) {
    if (op && op.type === 'wfhDays') {
      if (typeof op.from !== 'string' || !(op.from === '' || DAY_KEY.test(op.from)) || !Array.isArray(op.days)) return d;
      const rules = d.prefs.wfh.filter((r) => r.from !== op.from).concat([{ from: op.from, days: op.days, set: op.set || '' }]);
      return Object.assign({}, d, { prefs: normalizePrefs(Object.assign({}, d.prefs, { wfh: rules })) });
    }
    if (!op || !DAY_KEY.test(op.day)) return d;
    const day = normalizeDay(d.days[op.day]);
    const period = PERIODS.some((p) => p.id === op.period) ? op.period : null;
    if (op.type === 'feeling' && period && FEELING[op.feeling] && (!FEELING[op.feeling].only || FEELING[op.feeling].only === period)) {
      const f = FEELING[op.feeling];
      let list = day[period].feelings.filter((id) => id !== op.feeling);
      if (op.on && f.group) list = list.filter((id) => FEELING[id].group !== f.group);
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
  // What kind of day it is: what you picked, or else a weekend or holiday is a day off and a weekday is an
  // office day (or WFH on your usual WFH days)
  const knownType = (day) => (day && DAY_TYPES.some((t) => t.id === day.dayType) ? day.dayType : null);
  function wfhRuleFor(k) {
    let rule = null;
    data.prefs.wfh.forEach((r) => { if (r.from <= k) rule = r; });
    return rule;
  }
  const usualWfh = (k) => { const r = wfhRuleFor(k); return Boolean(r) && r.days.includes(fromKey(k).getDay()); };
  const wfhDaysNow = () => { const r = data.prefs.wfh[data.prefs.wfh.length - 1]; return r ? r.days : []; };
  const autoType = (k) => (isWeekend(k) || holidayName(k) ? 'off' : usualWfh(k) ? 'wfh' : 'office');
  const typeOf = (k, day) => knownType(day) || autoType(k);
  /** What the day-type switch shows as picked: nothing on a weekend you haven't marked */
  const shownType = (k, day) => knownType(day) || (isWeekend(k) ? null : autoType(k));
  const typeLabel = (t) => DAY_TYPES.find((x) => x.id === t).label;
  /** In front of the second part of the day: Office, WFH, Sick, a holiday's name… (nothing on a plain weekend) */
  function typePrefix(k, day) {
    const t = knownType(day);
    if (t) return typeLabel(t);
    const hol = holidayName(k);
    if (hol) return hol;
    return isWeekend(k) ? '' : typeLabel(autoType(k));
  }
  // On a day off (a weekend, unless it's marked Office or WFH, or a vacation day or holiday) the middle
  // two parts of the day are the afternoon and the evening. They're kept in the same two places as Work
  // and After Work, so changing a day's type never hides anything already logged.
  const OFF_PERIODS = {
    work: { name: 'Afternoon', color: '#FFD60A', icon: 'M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.95 12.65a4 4 0 0 0-5.93-4.13M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z' },
    afterWork: { name: 'Evening' }
  };
  const DAY_OFF_PERIODS = PERIODS.map((p) => (OFF_PERIODS[p.id] ? Object.assign({}, p, OFF_PERIODS[p.id]) : p));
  /** Stats can show one part of the day, or the whole day (every feeling of the day together) */
  const STATS_CHOICES = [{ id: 'day', name: 'All day' }].concat(PERIODS);
  const feelsOf = (day, period) => (period === 'day' ? PERIODS.reduce((a, p) => a.concat(day[p.id].feelings), []) : day[period].feelings);
  const isWorkDay = (k, day) => WORK_TYPES.includes(typeOf(k, day));
  const periodsFor = (k, day) => (isWorkDay(k, day) ? PERIODS : DAY_OFF_PERIODS);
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
    return Object.assign({}, theirs, { days, prefs: theirs.prefs.wfh.length ? theirs.prefs : mine.prefs });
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

  function setWfhDays(days) {
    const rules = data.prefs.wfh;
    const last = rules[rules.length - 1];
    const tk = todayKey();
    const from = !last ? '' : last.set === tk ? last.from : tk;     // changed again the same day: same rule
    commit({ type: 'wfhDays', from, days, set: tk });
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
    if (h >= 4 && h < (isWorkDay(k, getDay(k)) ? 11 : 12)) return 'morning';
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
    statsPeriod: settings.statsPeriod === 'day' || PERIODS.some((p) => p.id === settings.statsPeriod) ? settings.statsPeriod : 'morning',
    noteQuery: ''
  };
  let sheetOpen = false;
  let renderPending = false;

  const app = $('#app');
  app.innerHTML = `
    <main class="view" id="view"></main>
    <nav class="tabbar" aria-label="Tabs">
      <button class="tab" data-action="tab" data-tab="today">${svg(ICONS.today)}<span>Today</span></button>
      <button class="tab" data-action="tab" data-tab="stats">${svg(ICONS.stats)}<span>Stats</span></button>
      <button class="tab" data-action="tab" data-tab="notes">${svg(ICONS.notes)}<span>Notes</span></button>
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
    if (ui.tab === 'today') renderToday(); else if (ui.tab === 'notes') renderNotes(); else renderStats();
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
    const hol = holidayName(k);
    const sub = `${isToday || isYesterday ? WEEKDAYS[d.getDay()] + ', ' : ''}${d.getDate()} ${MONTHS[d.getMonth()]}${year}${hol ? ` · ${hol}` : ''}`;
    view.innerHTML = `
      ${topbar()}
      <div class="title-row">
        <div><h1>${title}</h1><p class="subtitle">${sub}</p></div>
        ${isToday ? '' : '<button class="pill-btn" data-action="go-today">Today</button>'}
      </div>
      ${weekStrip(k)}
      ${isToday ? nudge() : ''}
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

  /** Yesterday not (fully) logged: offer to add it, until it's done or you say not now */
  const listText = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  function nudge() {
    const yk = keyOf(addDays(fromKey(todayKey()), -1));
    if (settings.nudgeOff === yk) return '';
    const keys = loggedKeys(data);
    if (!keys.length || keys[0] > yk) return '';              // started with MYSELF today: nothing to catch up
    const yd = getDay(yk);
    const parts = periodsFor(yk, yd);
    const missing = parts.filter((p) => !yd[p.id].feelings.length && !yd[p.id].note.trim());
    if (!missing.length) return '';
    const names = missing.map((p) => p.name.toLowerCase());
    const what = missing.length === parts.length ? 'Nothing logged yesterday'
      : `Yesterday's ${listText(names)} ${missing.length > 1 ? 'aren\'t' : 'isn\'t'} logged`;
    return `<div class="banner nudge">
      <button class="nudge-main" data-action="nudge" data-key="${yk}" data-period="${missing[0].id}">
        <span class="tile" style="background:${rgba('#7D7AFF', 0.18)};color:#7D7AFF">${svg(missing[0].icon)}</span>
        <span class="t"><b>${what}</b>Add it now, while you remember.</span>
      </button>
      <button class="nudge-x" data-action="nudge-off" data-key="${yk}" aria-label="Not now">${svg(ICONS.x)}</button>
    </div>`;
  }

  function summaryFor(p, k, day) {
    const names = sortIds(day[p.id].feelings).map((id) => FEELING[id].label).join(', ');
    let text = names || (k === todayKey() ? 'Not logged yet' : 'Not logged');
    if (p.id === 'work') {
      const pre = typePrefix(k, day);
      if (pre) text = `${pre} · ${text}`;
    }
    if (day[p.id].note.trim()) text += ' · Note';
    return text;
  }
  const levelTag = (ids) => {
    const lv = levelOf(ids);
    return `<span class="tag lv"${lv ? '' : ' hidden'}><i style="background:${lv ? lv.color : 'transparent'}"></i>${lv ? lv.name : ''}</span>`;
  };
  const EXTRA_LABEL = { morning: 'Sleep', afterWork: 'Energy' };
  const extraButton = (f, pid, on) => `<button class="xfeel${on ? ' on' : ''}" data-action="feeling" data-period="${pid}" data-feeling="${f.id}" aria-pressed="${on}" style="--c:${f.color};--tint:${rgba(f.color, 0.2)}">${faceSvg(f, 1.7)}<span>${f.label}</span></button>`;
  function extraFeelings(pid, day) {
    const list = FEELINGS.filter((f) => f.only === pid);
    if (!list.length) return '';
    return `<div class="stack-8"><p class="section-label">${EXTRA_LABEL[pid] || 'Also'}</p>
      <div class="xfeels" role="group" aria-label="${EXTRA_LABEL[pid] || 'Also'}">${list.map((f) => extraButton(f, pid, day[pid].feelings.includes(f.id))).join('')}</div></div>`;
  }
  const feelingButton = (f, pid, on) => `<button class="feel${on ? ' on' : ''}" data-action="feeling" data-period="${pid}" data-feeling="${f.id}" aria-pressed="${on}" style="--c:${f.color};--tint:${rgba(f.color, 0.2)}">
      <span class="feel-c">${faceSvg(f, 1.7)}<span class="feel-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS.check}"/></svg></span></span>
      <span class="feel-l">${f.label}</span></button>`;

  function dayTypeControl(k, day) {
    const current = shownType(k, day);
    const label = holidayName(k) || (isWeekend(k) ? 'Weekend' : 'Work day');
    return `<div class="stack-8"><p class="section-label">${esc(label)}</p>
      <div class="seg" role="group" aria-label="Type of day">${DAY_TYPES.map((t) => `<button data-action="day-type" data-type="${t.id}" aria-pressed="${current === t.id}">${t.label}</button>`).join('')}</div></div>`;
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
        ${extraFeelings(p.id, day)}
        <div class="feelings" role="group" aria-label="${p.name} feelings">${FEELINGS.filter((f) => !f.only).map((f) => feelingButton(f, p.id, day[p.id].feelings.includes(f.id))).join('')}</div>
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
    // every button of that part (Well rested and Slept badly turn each other off)
    $$(`[data-action="feeling"][data-period="${pid}"]`, view).forEach((b) => {
      const on = day[pid].feelings.includes(b.dataset.feeling);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    refreshHead(pid, k, day);
    refreshWeekDot(k, day);
  }

  function setDayType(type) {
    const k = ui.date;
    let next = knownType(getDay(k)) === type ? null : type;
    if (!isWeekend(k) && next === autoType(k)) next = null;     // the day's own type: nothing to keep
    const day = commit({ type: 'dayType', day: k, dayType: next });
    const current = shownType(k, day);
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
    const pInfo = STATS_CHOICES.find((p) => p.id === period);
    const days = [];
    for (let i = 1; i <= count; i++) {
      const k = prefix + pad(i);
      days.push({ k, n: i, day: data.days[k] ? getDay(k) : null, future: k > tk });
    }
    if (!ui.statsDay || !ui.statsDay.startsWith(prefix)) {
      const logged = days.filter((o) => o.day && !o.future && (hasFeelings(o.day) || hasNotes(o.day)));
      ui.statsDay = tk.startsWith(prefix) ? tk : (logged.length ? logged[logged.length - 1].k : null);
    }
    const loggedN = days.filter((o) => o.day && feelsOf(o.day, period).length).length;
    const isThisMonth = y === tDate.getFullYear() && m === tDate.getMonth();
    const cells = days.map((o, i) => {
      const lv = o.day ? levelOf(feelsOf(o.day, period)) : null;
      const hol = holidayName(o.k);
      const t = o.day ? typeOf(o.k, o.day) : hol ? 'off' : null;
      const vacation = t === 'off' && !isWeekend(o.k);
      const mark = t === 'wfh' ? ICONS.house : t === 'sick' ? ICONS.thermo : vacation ? ICONS.sun : '';
      const cls = ['cal-d', lv ? 'painted' : '', o.future ? 'future' : '', o.k === tk ? 'today' : ''].filter(Boolean).join(' ');
      const style = `${i === 0 ? `grid-column:${lead + 1};` : ''}${lv ? `background:${lv.color};` : ''}`;
      const label = `${WEEKDAYS[fromKey(o.k).getDay()]} ${o.n} ${MONTHS[m]}${lv ? ', ' + lv.name : o.future ? '' : ', not logged'}${t === 'wfh' ? ', WFH' : t === 'sick' ? ', sick' : vacation ? `, ${hol || 'day off'}` : ''}`;
      return `<button class="${cls}" data-action="stats-day" data-key="${o.k}" aria-pressed="${o.k === ui.statsDay}" aria-label="${label}"${o.future ? ' disabled' : ''}${style ? ` style="${style}"` : ''}>${o.n}${mark ? svg(mark, 'mk', 'stroke-width="2.8"') : ''}</button>`;
    }).join('');
    view.innerHTML = `
      ${topbar()}
      <h1>Stats</h1>
      ${summaryCard(days, y, m)}
      <div class="stack-8"><p class="section-label">Show on calendar</p>
        <div class="seg fit" role="group" aria-label="Part of the day">${STATS_CHOICES.map((p) => `<button data-action="stats-period" data-period="${p.id}" aria-pressed="${p.id === period}">${p.name}</button>`).join('')}</div>
      </div>
      <section class="card pad stack-12">
        <div class="cal-head">
          <div><h2>${MONTHS[m]} ${y}</h2><p>${period === 'day' ? 'Logged' : `${pInfo.name} logged`} on ${plural(loggedN, 'day')}</p></div>
          <div class="cal-nav">
            <button class="round-btn" data-action="month" data-step="-1" aria-label="Previous month">${svg(ICONS.left)}</button>
            <button class="round-btn" data-action="month" data-step="1" aria-label="Next month"${isThisMonth ? ' disabled' : ''}>${svg(ICONS.right)}</button>
          </div>
        </div>
        <div class="cal-week" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
        <div class="cal-grid">${cells}</div>
        <div class="legend">${LEVELS.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join('')}<span>${svg(ICONS.house, '', 'stroke-width="2.6"')}WFH</span><span>${svg(ICONS.sun, '', 'stroke-width="2.6"')}Day off</span><span>${svg(ICONS.thermo, '', 'stroke-width="2.6"')}Sick</span></div>
        ${OFF_PERIODS[period] ? `<p class="cal-note">On days off, ${pInfo.name} shows the ${OFF_PERIODS[period].name.toLowerCase()}.</p>` : ''}
      </section>
      ${dayDetail(ui.statsDay)}
      ${CHARTS.map((c) => moodChart(days, m, c)).join('')}
      ${weekdayChart(y, m)}
      ${mostLogged(days, period, pInfo, m)}
      ${claudeCard(y, m)}`;
  }

  function dayDetail(k) {
    if (!k) return '<section class="card pad"><p class="empty">Nothing logged this month yet.</p></section>';
    const day = getDay(k);
    const d = fromKey(k);
    const type = typePrefix(k, day) || 'Weekend';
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
      <div class="detail-head"><h2>${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}</h2><span class="tag">${esc(type)}</span></div>
      <div class="band" aria-hidden="true">${PERIODS.map((p) => { const lv = levelOf(day[p.id].feelings); return `<span style="background:${lv ? lv.color : '#2C2C2E'}"></span>`; }).join('')}</div>
      ${rows}
      <button class="btn wide" data-action="edit-day" data-key="${k}">${k === todayKey() ? 'Log today' : 'Edit this day'}</button>
    </section>`;
  }

  // One chart for each kind of day: office days, WFH days and days off, on the same Great-to-Rough scale
  const CHARTS = [
    { id: 'office', title: 'Office days', on: 'office days', color: '#F2F2F7', periods: PERIODS },
    { id: 'wfh', title: 'WFH days', on: 'WFH days', color: '#64D2FF', periods: PERIODS },
    { id: 'off', title: 'Days off', on: 'days off', color: '#BF5AF2', periods: DAY_OFF_PERIODS, sub: 'Weekends, vacation and holidays' },
    { id: 'sick', title: 'Sick days', on: 'sick days', color: '#AC8E68', periods: DAY_OFF_PERIODS, onlyIfAny: true }
  ];

  function moodChart(days, m, c) {
    const X = (i) => 44 + (i * 268) / 3;
    const Y = (v) => 12 + (2 - Math.max(-2, Math.min(2, v))) * 32;
    const ds = days.filter((o) => o.day && !o.future && hasFeelings(o.day) && typeOf(o.k, o.day) === c.id);
    const head = `<div><h2>${c.title}</h2><p class="subtitle small">${c.sub || 'Average mood for each part of the day'}, ${MONTHS[m]}</p></div>`;
    if (!ds.length) return c.onlyIfAny ? '' : `<section class="card pad stack-12">${head}<p class="empty">Nothing logged on ${c.on} in ${MONTHS[m]}.</p></section>`;
    const pts = [];
    let after = null;
    c.periods.forEach((p, i) => {
      const vals = ds.map((o) => o.day[p.id].feelings).filter((a) => a.length).map(avgScore);
      if (!vals.length) return;
      const v = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (p.id === 'afterWork') after = v;
      pts.push([X(i).toFixed(1), Y(v).toFixed(1)]);
    });
    const line = pts.length > 1 ? `<polyline points="${pts.map((pt) => pt.join(',')).join(' ')}" fill="none" stroke="${c.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : '';
    const dots = pts.map((pt) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="4.5" fill="${c.color}" stroke="#1C1C1E" stroke-width="2"/>`).join('');
    const xLabels = c.periods.map((p, i) => `<text x="${X(i).toFixed(1)}" y="162" text-anchor="middle">${p.name}</text>`).join('');
    // the part of the day after work (or the evening): how the day ends up
    const lv = after === null ? null : levelFor(after);
    const third = c.periods.find((p) => p.id === 'afterWork').name;
    return `<section class="card pad stack-12">${head}
      <div class="chart"><svg viewBox="0 0 326 168" role="img" aria-label="Average mood for each part of the day on ${c.on}: ${c.periods.map((p) => p.name).join(', ')}">
        <path d="M44 12H312M44 76H312M44 140H312" stroke="#3A3A3C" stroke-dasharray="3 4" fill="none"/>
        <text x="0" y="16">Great</text><text x="0" y="80">Fine</text><text x="0" y="144">Rough</text>${xLabels}
        ${line}${dots}
      </svg></div>
      <div class="lg-row"><span class="lg-sw" style="background:${c.color}"></span><span class="lg-count">${plural(ds.length, 'day')} logged</span>
        <span class="lg-after">${third} <span class="tag"><i style="background:${lv ? lv.color : '#48484A'}"></i>${lv ? lv.name : 'n/a'}</span></span></div>
    </section>`;
  }

  const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
  const dayAvg = (day) => { const ids = allIds(day); return ids.length ? avgScore(ids) : null; };
  const NOTICEABLE = 0.25;            // a difference smaller than this (on the -2.5 to 2 scale) is "about the same"

  /** The month in a few plain sentences */
  function summaryCard(days, y, m) {
    const head = `<h2>${MONTHS[m]} at a glance</h2>`;
    const logged = days.filter((o) => o.day && !o.future && hasFeelings(o.day));
    if (logged.length < 3) return `<section class="card pad stack-12">${head}<p class="empty">Log a few more days to see a summary here.</p></section>`;
    const by = { office: [], wfh: [], off: [], sick: [] };
    logged.forEach((o) => { const t = typeOf(o.k, o.day); if (by[t]) by[t].push(o); });
    const avgOf = (list) => mean(list.map((o) => dayAvg(o.day)));
    const lines = [];
    const compare = (aName, a, bName, b) => {
      const [hiName, hi, loName, lo] = a >= b ? [aName, a, bName, b] : [bName, b, aName, a];
      const hl = levelFor(hi).name;
      const ll = levelFor(lo).name;
      if (hi - lo < NOTICEABLE) return `${aName} and ${bName.toLowerCase()} felt about the same${hl === ll ? ` (${hl})` : ''}.`;
      return `${hiName} felt better than ${loName.toLowerCase()}${hl === ll ? '' : ` (${hl} vs ${ll})`}.`;
    };
    if (by.office.length >= 2 && by.wfh.length >= 2) lines.push(compare('WFH days', avgOf(by.wfh), 'Office days', avgOf(by.office)));
    const work = by.office.concat(by.wfh);
    if (work.length >= 2 && by.off.length >= 2) lines.push(compare('Days off', avgOf(by.off), 'Work days', avgOf(work)));
    // the best and the roughest part of the day (with at least 2 days behind it)
    const cells = [];
    [['office', PERIODS, 'office days'], ['wfh', PERIODS, 'WFH days'], ['off', DAY_OFF_PERIODS, 'days off']].forEach(([t, periods, on]) => {
      periods.forEach((p) => {
        const vals = by[t].map((o) => o.day[p.id].feelings).filter((a) => a.length).map(avgScore);
        if (vals.length >= 2) cells.push({ v: mean(vals), text: `${p.name} on ${on}` });
      });
    });
    if (cells.length >= 2) {
      cells.sort((a, b) => a.v - b.v);
      const lo = cells[0];
      const hi = cells[cells.length - 1];
      if (hi.v - lo.v >= NOTICEABLE) {
        lines.push(`Best part of the day: ${hi.text} (${levelFor(hi.v).name}).`);
        lines.push(`Roughest: ${lo.text} (${levelFor(lo.v).name}).`);
      }
    }
    const counts = {};
    logged.forEach((o) => { new Set(allIds(o.day)).forEach((id) => { counts[id] = (counts[id] || 0) + 1; }); });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || FEELING[a].order - FEELING[b].order)[0];
    if (top) lines.push(`Most logged feeling: ${FEELING[top].label}, on ${plural(counts[top], 'day')}.`);
    if (by.sick.length) lines.push(`${plural(by.sick.length, 'sick day')}.`);
    // compared with the month before
    const pm = new Date(y, m - 1, 1);
    const prefix = `${pm.getFullYear()}-${pad(pm.getMonth() + 1)}-`;
    const before = Object.keys(data.days).filter((k) => k.startsWith(prefix)).map((k) => dayAvg(getDay(k))).filter((v) => v !== null);
    if (before.length >= 3) {
      const now = avgOf(logged);
      const was = mean(before);
      const pName = MONTHS[pm.getMonth()];
      lines.push(Math.abs(now - was) < NOTICEABLE ? `About the same as ${pName} overall.` : now > was ? `Better than ${pName} overall.` : `Rougher than ${pName} overall.`);
    }
    return `<section class="card pad stack-12">${head}<ul class="sum-list">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`;
  }

  /** Average mood for each weekday, over the 12 weeks up to the end of the month shown */
  function weekdayChart(y, m) {
    const tk = todayKey();
    const monthEnd = keyOf(new Date(y, m + 1, 0));
    const endKey = monthEnd < tk ? monthEnd : tk;
    const startKey = keyOf(addDays(fromKey(endKey), -83));
    const vals = Array.from({ length: 7 }, () => []);
    Object.keys(data.days).forEach((k) => {
      if (k < startKey || k > endKey) return;
      const v = dayAvg(getDay(k));
      if (v !== null) vals[(fromKey(k).getDay() + 6) % 7].push(v);   // Monday first
    });
    const head = `<div><h2>Weekdays</h2><p class="subtitle small">Average mood for each weekday, the last 12 weeks</p></div>`;
    if (vals.reduce((n, a) => n + a.length, 0) < 5) return `<section class="card pad stack-12">${head}<p class="empty">Log a couple of weeks to see which days feel best.</p></section>`;
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const X = (i) => 56 + (i * 244) / 6;
    const Y = (v) => 12 + (2 - Math.max(-2, Math.min(2, v))) * 32;
    const avgs = vals.map((a) => (a.length ? mean(a) : null));
    const bars = avgs.map((v, i) => {
      const x = X(i);
      if (v === null) return `<path d="M${(x - 8).toFixed(1)} 140H${(x + 8).toFixed(1)}" stroke="#48484A" stroke-width="3" stroke-linecap="round"/>`;
      const top = Math.min(Y(v), 136);
      return `<rect x="${(x - 11).toFixed(1)}" y="${top.toFixed(1)}" width="22" height="${(140 - top).toFixed(1)}" rx="5" fill="${levelFor(v).color}"/>`;
    }).join('');
    const labels = names.map((n, i) => `<text x="${X(i).toFixed(1)}" y="162" text-anchor="middle">${n[0]}</text>`).join('');
    const known = avgs.map((v, i) => ({ v, i })).filter((o) => o.v !== null && vals[o.i].length >= 2);
    let note = '';
    if (known.length >= 2) {
      known.sort((a, b) => a.v - b.v);
      const lo = known[0];
      const hi = known[known.length - 1];
      if (hi.v - lo.v >= NOTICEABLE) note = `<p class="chart-note">Best: ${names[hi.i]} (${levelFor(hi.v).name}) · Roughest: ${names[lo.i]} (${levelFor(lo.v).name})</p>`;
    }
    return `<section class="card pad stack-12">${head}
      <div class="chart"><svg viewBox="0 0 326 168" role="img" aria-label="Average mood for each weekday: ${names.map((n, i) => `${n} ${avgs[i] === null ? 'not logged' : levelFor(avgs[i]).name}`).join(', ')}">
        <path d="M44 12H312M44 76H312M44 140H312" stroke="#3A3A3C" stroke-dasharray="3 4" fill="none"/>
        <text x="0" y="16">Great</text><text x="0" y="80">Fine</text><text x="0" y="144">Rough</text>${labels}
        ${bars}
      </svg></div>${note}
    </section>`;
  }
  function mostLogged(days, period, pInfo, m) {
    const counts = {};
    // the days each feeling was logged on (in the whole day: once a day, whichever part)
    days.forEach((o) => { if (o.day) new Set(feelsOf(o.day, period)).forEach((id) => { counts[id] = (counts[id] || 0) + 1; }); });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || FEELING[a].order - FEELING[b].order).slice(0, 5);
    const also = OFF_PERIODS[period] ? ` (the ${OFF_PERIODS[period].name.toLowerCase()} on days off)` : '';
    const head = `<div><h2>Most logged</h2><p class="subtitle small">${period === 'day' ? 'The whole day' : pInfo.name}${also}, ${MONTHS[m]}</p></div>`;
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

  // ---------- Notes ----------
  const fold = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** A day's heading: Today, Yesterday or the weekday, then the date */
  function dayHeading(k) {
    const d = fromKey(k);
    const tk = todayKey();
    const yk = keyOf(addDays(fromKey(tk), -1));
    const year = d.getFullYear() !== fromKey(tk).getFullYear() ? ` ${d.getFullYear()}` : '';
    const name = k === tk ? 'Today' : k === yk ? 'Yesterday' : WEEKDAYS[d.getDay()];
    return `${name}, ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
  }
  /** Every note: the newest day first, and each day's notes in the order of the day */
  function noteItems() {
    const out = [];
    Object.keys(data.days).sort().reverse().forEach((k) => {
      const day = getDay(k);
      periodsFor(k, day).forEach((p) => {
        const note = day[p.id].note.trim();
        if (note) out.push({ k, p, day, note });
      });
    });
    return out;
  }
  function highlight(text, q) {
    if (!q) return esc(text);
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      out += `${esc(text.slice(last, m.index))}<mark>${esc(m[0])}</mark>`;
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }
  /** One note, compact: the part of the day (in its colour), its feelings and mood on one line, the note below */
  function noteRow(it, q) {
    const ids = sortIds(it.day[it.p.id].feelings);
    const lv = levelOf(ids);
    return `<button class="note-row" data-action="open-note" data-key="${it.k}" data-period="${it.p.id}">
      <span class="nr-top"><span class="nr-part" style="color:${it.p.color}">${it.p.name}</span> ${ids.length ? `<span class="nr-feel">${ids.map((id) => FEELING[id].label).join(', ')}</span> ` : ''}${lv ? `<span class="nr-level"><i style="background:${lv.color}"></i>${lv.name}</span>` : ''}</span>
      <span class="ni-text">${highlight(it.note, q)}</span>
    </button>`;
  }
  function noteList() {
    const raw = ui.noteQuery.trim();
    const q = fold(raw);
    const all = noteItems();
    if (!all.length) return '<p class="empty">No notes yet. Write one under any part of the day.</p>';
    const items = q ? all.filter((it) => fold(`${it.note} ${it.p.name} ${it.day[it.p.id].feelings.map((id) => FEELING[id].label).join(' ')} ${dayHeading(it.k)} ${holidayName(it.k) || ''}`).includes(q)) : all;
    if (!items.length) return `<p class="empty">No notes match “${esc(raw)}”.</p>`;
    // one group for each day
    const groups = [];
    items.forEach((it) => {
      const g = groups[groups.length - 1];
      if (g && g.k === it.k) g.items.push(it); else groups.push({ k: it.k, day: it.day, items: [it] });
    });
    return `<p class="muted small">${plural(items.length, 'note')} on ${plural(groups.length, 'day')}</p>
      ${groups.map((g) => `<section class="note-day">
        <h2 class="section-label nd-head"><span>${esc(dayHeading(g.k))}</span><span>${esc(typePrefix(g.k, g.day) || 'Weekend')}</span></h2>
        <div class="card note-group">${g.items.map((it) => noteRow(it, raw)).join('')}</div>
      </section>`).join('')}`;
  }
  function renderNotes() {
    view.innerHTML = `
      ${topbar()}
      <h1>Notes</h1>
      <div class="search">${svg(ICONS.search)}<input type="search" id="note-q" placeholder="Search notes" value="${esc(ui.noteQuery)}" autocomplete="off" autocorrect="off" enterkeyhint="search" aria-label="Search notes">
        <button class="search-x" data-action="clear-search" aria-label="Clear the search"${ui.noteQuery ? '' : ' hidden'}>${svg(ICONS.x)}</button></div>
      <div class="note-list" id="note-list">${noteList()}</div>`;
  }
  /** Open a day on Today with one part of it open, scrolled into view */
  function openDay(k, pid) {
    if (isTyping()) document.activeElement.blur();
    ui.tab = 'today';
    ui.date = k;
    ui.open = pid;
    render({ top: true });
    setTimeout(() => { const c = $(`.period[data-period="${pid}"]`, view); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
  }

  // ---------- Face ID lock ----------
  let lockAvailable = null;                // unknown until checked
  let lockEl = null;
  let hiddenAt = 0;
  const AWAY = 60000;                      // locks again after a minute away
  const markAwake = () => { try { sessionStorage.setItem('myself.awake', String(Date.now())); } catch (e) { /* private mode */ } };
  const isLocked = () => Boolean(lockEl) && !lockEl.classList.contains('cover');
  /** The lock screen (or, with cover, a blank screen while the app is in the background) */
  function showLock(cover = false) {
    if (!lockEl) {
      lockEl = document.createElement('div');
      lockEl.className = 'lock';
      lockEl.setAttribute('role', 'dialog');
      lockEl.setAttribute('aria-modal', 'true');
      lockEl.setAttribute('aria-label', 'MYSELF is locked');
      document.body.appendChild(lockEl);
    }
    lockEl.classList.toggle('cover', cover);
    lockEl.innerHTML = cover ? '<span class="wordmark">MYSELF</span>' : `
      <span class="wordmark">MYSELF</span>
      <span class="lock-icon">${svg(ICONS.lock)}</span>
      <h2>MYSELF is locked</h2>
      <button class="btn primary" data-action="unlock">${svg(ICONS.faceId)}Unlock with Face ID</button>
      <p class="msg" id="unlock-msg" role="status"></p>
      <button class="link-btn" data-action="lock-help">Can't unlock?</button>
      <div class="lock-help" hidden>
        <p class="muted small">If Face ID keeps failing, set the lock up again. Your phone asks for Face ID or its passcode first, so only you can do it.</p>
        <button class="btn" data-action="lock-reset">Set up Face ID again</button>
      </div>`;
    app.inert = true;
    if (isTyping()) document.activeElement.blur();
  }
  function hideLock() {
    if (lockEl) { lockEl.remove(); lockEl = null; }
    app.inert = false;
  }
  function lockMsg(id, text) {
    const el = $(id);
    if (el) { el.textContent = text; el.className = 'msg error'; }
  }
  function tryUnlock() {
    unlock().then(() => { markAwake(); hideLock(); }).catch((err) => lockMsg('#unlock-msg', err.message));
  }
  function resetLock() {
    setUpLock().then(() => { markAwake(); hideLock(); toast('Face ID lock set up again'); }).catch((err) => lockMsg('#unlock-msg', err.message));
  }
  function toggleLock(el) {
    if (lockOn()) {
      turnOffLock();
      el.setAttribute('aria-checked', 'false');
      toast('Face ID lock is off');
      return;
    }
    setUpLock().then(() => { markAwake(); el.setAttribute('aria-checked', 'true'); toast('Face ID lock is on'); })
      .catch((err) => lockMsg('#lock-msg', err.message));
  }

  // ---------- Claude's take ----------
  // Claude reads a week or a month of the log and writes what stands out (claude.js does the asking).
  const ai = { busy: null, error: null, errorFor: null };
  const AI_SYSTEM = `You are Claude, writing a short review of one person's mood log inside their personal app, MYSELF.

About the log:
- Each day has four parts. On work days: Morning, Work, After Work and Night. On days off and sick days: Morning, Afternoon, Evening and Night.
- Each part can have several feelings and a note. Each day has a type: Office, WFH, Day off (weekends, public holidays, vacation) or Sick.
- In the morning they can also say how they slept (Well rested or Slept badly), and after work (or in the evening) whether they're Mentally tired. These count as feelings too.
- Every feeling has a score, and the app averages them into levels: Great (1.5 and up), Good (0.75 to 1.5), Fine (0 to 0.75), Low (-1 to 0) and Rough (below -1).
- The point of the app is to see how work affects the rest of the day, and how office days, WFH days and days off differ.

How to write:
- Talk to the person as "you", in plain, warm English. Be honest and specific: name days and parts of the day, and quote a few words from their notes when it helps.
- Base everything on the log. When there's too little to draw a conclusion, say so instead of guessing.
- Don't diagnose anything or give medical advice. If the log shows a lot of distress (for example frequent panic attacks, many Rough days, or notes about pain or feeling very low), say so kindly and suggest talking it over with someone they trust or a doctor.
- Keep it short enough to read on a phone.

Reply with only a JSON object, with no other text, in this shape:
{"headline": "one sentence", "summary": "2 to 4 sentences", "observations": ["3 to 6 short points"], "patterns": ["0 to 4 links between work and the rest of the day, or between parts of the day"], "conclusions": ["1 to 3 short points"], "suggestions": ["1 to 3 small, concrete things to try"]}`;
  const r2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  const longDate = (k) => { const d = fromKey(k); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  function rangeText(a, b) {
    const da = fromKey(a);
    const db = fromKey(b);
    return da.getMonth() === db.getMonth() ? `${da.getDate()}–${db.getDate()} ${MONTHS[db.getMonth()]}` : `${da.getDate()} ${MONTHS[da.getMonth()]} – ${db.getDate()} ${MONTHS[db.getMonth()]}`;
  }
  function keysIn(start, end) {
    const out = [];
    for (let d = fromKey(start); keyOf(d) <= end; d = addDays(d, 1)) out.push(keyOf(d));
    return out;
  }
  /** The last 7 days, or the month shown (so far), ending today at the latest */
  function aiPeriod(kind, y, m) {
    const tk = todayKey();
    const first = keyOf(new Date(y, m, 1));
    const last = keyOf(new Date(y, m + 1, 0));
    const end = last < tk ? last : tk;
    if (kind === 'month') return { kind, start: first, end, id: `month:${first.slice(0, 7)}`, label: `${MONTHS[m]} ${y}${end < last ? ' so far' : ''}`, noun: 'month' };
    const start = keyOf(addDays(fromKey(end), -6));
    return { kind: 'week', start, end, id: `week:${end}`, label: rangeText(start, end), noun: 'week' };
  }
  function hashText(t) {
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  /** Changes when anything Claude was given changes */
  const aiSig = (p) => hashText(JSON.stringify(keysIn(p.start, p.end).map((k) => { const day = getDay(k); return [k, typeOf(k, day), PERIODS.map((x) => [day[x.id].feelings, day[x.id].note])]; })));
  const loggedIn = (p) => keysIn(p.start, p.end).filter((k) => data.days[k] && dayHasContent(getDay(k))).length;

  function aiPrompt(p) {
    const keys = keysIn(p.start, p.end);
    const lines = [];
    keys.forEach((k) => {
      const day = getDay(k);
      const t = typeOf(k, day);
      const hol = holidayName(k);
      let type = typeLabel(t);
      if (t === 'off' && !knownType(day)) type = hol ? `Day off (${hol})` : 'Day off (weekend)';
      else if (hol) type += ` (${hol})`;
      const parts = periodsFor(k, day).map((pp) => {
        const f = sortIds(day[pp.id].feelings).map((id) => FEELING[id].label);
        const n = day[pp.id].note.trim().replace(/\s+/g, ' ');
        if (!f.length && !n) return null;
        return `  ${pp.name}: ${f.length ? f.join(', ') : 'no feelings'}${n ? ` | note: "${n}"` : ''}`;
      }).filter(Boolean);
      const d = fromKey(k);
      lines.push(`${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${type}${parts.length ? '' : ' · nothing logged'}`);
      parts.forEach((x) => lines.push(x));
    });
    // the app's own numbers, so the review agrees with the charts
    const nums = [];
    [['office', 'Office days', PERIODS], ['wfh', 'WFH days', PERIODS], ['off', 'Days off', DAY_OFF_PERIODS], ['sick', 'Sick days', DAY_OFF_PERIODS]].forEach(([t, name, periods]) => {
      const ds = keys.map((k) => ({ k, day: getDay(k) })).filter((o) => hasFeelings(o.day) && typeOf(o.k, o.day) === t);
      if (!ds.length) return;
      const avg = mean(ds.map((o) => dayAvg(o.day)));
      const per = periods.map((pp) => {
        const v = ds.map((o) => o.day[pp.id].feelings).filter((a) => a.length).map(avgScore);
        return v.length ? `${pp.name} ${r2(mean(v))} (${levelFor(mean(v)).name})` : null;
      }).filter(Boolean).join(', ');
      nums.push(`- ${name} (${plural(ds.length, 'day')}): whole day ${r2(avg)} (${levelFor(avg).name}); ${per}`);
    });
    const counts = {};
    keys.forEach((k) => { new Set(allIds(getDay(k))).forEach((id) => { counts[id] = (counts[id] || 0) + 1; }); });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 5).map((id) => `${FEELING[id].label} (${plural(counts[id], 'day')})`);
    if (top.length) nums.push(`- Most logged feelings: ${top.join(', ')}`);
    // the week or month before, to compare
    let prevStart;
    let prevEnd;
    let prevName;
    if (p.kind === 'month') {
      const s = fromKey(p.start);
      prevStart = keyOf(new Date(s.getFullYear(), s.getMonth() - 1, 1));
      prevEnd = keyOf(new Date(s.getFullYear(), s.getMonth(), 0));
      prevName = MONTHS[fromKey(prevStart).getMonth()];
    } else {
      prevEnd = keyOf(addDays(fromKey(p.start), -1));
      prevStart = keyOf(addDays(fromKey(p.start), -7));
      prevName = `the 7 days before (${rangeText(prevStart, prevEnd)})`;
    }
    const prev = keysIn(prevStart, prevEnd).map((k) => dayAvg(getDay(k))).filter((v) => v !== null);
    if (prev.length) nums.push(`- ${prevName}: whole day ${r2(mean(prev))} (${levelFor(mean(prev)).name}), ${plural(prev.length, 'day')} logged`);
    const prompt = `Please review my ${p.kind === 'week' ? 'last 7 days' : 'month'}: ${p.label} (${longDate(p.start)} to ${longDate(p.end)}). Today is ${longDate(todayKey())}.

Feelings and their scores: ${FEELINGS.map((f) => `${f.label} ${f.score}`).join(', ')}.

The app's own averages for this period, on that scale:
${nums.join('\n') || '- not enough logged to average'}

The log, day by day:
${lines.join('\n')}`;
    return { system: AI_SYSTEM, prompt };
  }

  function reportHtml(r) {
    const list = (title, items) => (items.length ? `<div class="ai-sec"><h3>${title}</h3><ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '');
    return `<div class="ai-report">
      ${r.headline ? `<p class="ai-headline">${esc(r.headline)}</p>` : ''}
      ${r.summary ? `<p class="ai-summary">${esc(r.summary)}</p>` : ''}
      ${list('What stands out', r.observations)}${list('Patterns', r.patterns)}${list('Conclusions', r.conclusions)}${list('Things to try', r.suggestions)}
    </div>`;
  }

  function claudeCard(y, m) {
    const c = claudeConfig();
    const head = `<div class="ai-head"><span class="tile" style="background:${rgba('#E8A87C', 0.18)};color:#E8A87C">${svg(ICONS.spark)}</span>
      <div><h2>Claude's take</h2><p class="subtitle small">Your week or month, read by Claude</p></div></div>`;
    if (!c.key) {
      return `<section class="card pad stack-12" id="claude-card">${head}
        <p class="muted small">Claude can write a summary of your last 7 days or your month here, with what stands out, patterns and conclusions. It needs an Anthropic API key, which is separate from your Claude subscription: each summary costs a few cents.</p>
        <button class="btn wide" data-action="open-settings">Set it up in Settings</button></section>`;
    }
    const kind = settings.aiKind === 'month' ? 'month' : 'week';
    const p = aiPeriod(kind, y, m);
    const seg = `<div class="seg equal" role="group" aria-label="What Claude reads">${[['week', 'Last 7 days'], ['month', MONTHS[m]]].map(([id, label]) => `<button data-action="ai-kind" data-kind="${id}" aria-pressed="${kind === id}">${label}</button>`).join('')}</div>`;
    const logged = loggedIn(p);
    const saved = savedReport(p.id);
    let body;
    if (ai.busy === p.id) {
      body = `<div class="ai-busy" role="status"><span class="spinner"></span>Claude is reading your ${p.noun}…</div>`;
    } else if (saved) {
      const changed = saved.sig !== aiSig(p);
      body = `${reportHtml(saved.report)}
        <p class="muted small">Written ${dayText(saved.at)}, ${clock(saved.at)} by Claude ${esc(modelName(saved.model))}${saved.cut ? ' · cut short' : ''}${changed ? ' · your log has changed since' : ''}</p>
        <button class="btn wide" data-action="ai-run"${ai.busy ? ' disabled' : ''}>${svg(ICONS.sync)}Write it again</button>`;
    } else if (!logged) {
      body = `<p class="empty">Nothing logged in this ${p.noun} yet.</p>`;
    } else {
      body = `<button class="btn primary wide" data-action="ai-run"${ai.busy ? ' disabled' : ''}>${svg(ICONS.spark)}Ask Claude</button>
        <p class="muted small">Sends this ${p.noun}'s log (day types, feelings and notes) to Anthropic, for Claude ${esc(modelName(c.model))} to read.</p>`;
    }
    const err = ai.error && ai.errorFor === p.id ? `<p class="msg error" role="status">${esc(ai.error)}</p>` : '';
    return `<section class="card pad stack-12" id="claude-card">${head}${seg}<p class="muted small">${esc(p.label)} · ${plural(logged, 'day')} logged</p>${body}${err}</section>`;
  }
  function refreshClaudeCard() {
    const el = $('#claude-card');
    if (el) el.outerHTML = claudeCard(ui.month.y, ui.month.m);
  }
  async function runClaude() {
    if (ai.busy) return;
    const p = aiPeriod(settings.aiKind === 'month' ? 'month' : 'week', ui.month.y, ui.month.m);
    const sig = aiSig(p);
    ai.busy = p.id;
    ai.error = null;
    refreshClaudeCard();
    try {
      const res = await askClaude(aiPrompt(p));
      saveReport(p.id, { at: Date.now(), model: res.model, sig, report: parseReport(res.text), cut: res.stop === 'max_tokens' });
    } catch (err) {
      ai.error = err.message;
      ai.errorFor = p.id;
    } finally {
      ai.busy = null;
      if (ui.tab === 'stats') refreshClaudeCard();
    }
  }

  function claudeGroup() {
    const c = claudeConfig();
    const inner = c.key
      ? `<div class="switch-row"><div><b class="row-title">API key saved</b><span class="muted small">On this phone only, ending in ${esc(c.key.slice(-4))}</span></div>
          <button class="btn small" data-action="ai-remove-key">Remove</button></div>
        <label class="field-row"><span class="row-title">Model</span><select id="ai-model" aria-label="Claude model">${CLAUDE_MODELS.map((mm) => `<option value="${mm.id}"${mm.id === c.model ? ' selected' : ''}>${mm.name}, ${mm.note}</option>`).join('')}</select></label>`
      : `<div><b class="row-title">Claude's take</b><span class="muted small">A summary of your last 7 days or your month at the bottom of Stats. It needs an Anthropic API key, which is separate from your Claude subscription and paid per use (a few cents a summary).</span></div>
        <div class="key-row"><input type="password" id="ai-key" placeholder="sk-ant-…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Anthropic API key">
          <button class="btn primary small" data-action="ai-save-key">Save</button></div>
        <a class="link-btn" href="https://platform.claude.com/" target="_blank" rel="noopener">Get a key in the Claude Console</a>`;
    return `<div class="group"><p class="section-label">Claude</p><div class="card pad stack-12">${inner}</div>
      <p class="msg" id="ai-msg" role="status"></p>
      <p class="muted small">The key stays on this phone; it isn't saved in GitHub or Google Drive. When you ask, that week's or month's log (day types, feelings and notes) goes to Anthropic for Claude to read.</p></div>`;
  }
  function aiMsg(text, kind = '') {
    const el = $('#ai-msg');
    if (el) { el.textContent = text; el.className = `msg ${kind}`; }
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

  function workWeekGroup() {
    const on = wfhDaysNow();
    return `<div class="group"><p class="section-label">Work week</p>
      <div class="card pad stack-12">
        <div><b class="row-title">Usual WFH days</b><span class="muted small">They start as WFH, so you only tap on days that are different.</span></div>
        <div class="daypick" role="group" aria-label="Usual WFH days">${[1, 2, 3, 4, 5].map((n) => `<button data-action="wfh-day" data-wd="${n}" aria-pressed="${on.includes(n)}" aria-label="${WEEKDAYS[n]}">${WEEKDAYS[n].slice(0, 3)}</button>`).join('')}</div>
      </div>
      <p class="muted small">If you change them later, the days before stay as they were. Swedish public holidays, Christmas Eve, Midsummer Eve and New Year's Eve are days off by themselves, and you can still change any day.</p>
    </div>`;
  }
  function privacyGroup() {
    const on = lockOn();
    const row = lockAvailable === false && !on
      ? '<div class="switch-row"><div><b class="row-title">Face ID lock</b><span class="muted small">Not available in this browser.</span></div></div>'
      : `<div class="switch-row"><div><b class="row-title">Face ID lock</b><span class="muted small">Ask for Face ID when MYSELF opens</span></div>
          <button class="switch" role="switch" aria-checked="${on}" aria-label="Face ID lock" data-action="lock-toggle"></button></div>`;
    return `<div class="group"><p class="section-label">Privacy</p><div class="card pad">${row}</div>
      <p class="msg" id="lock-msg" role="status"></p>
      <p class="muted small">MYSELF locks when it opens and after a minute away. It uses a passkey saved in your iCloud Keychain, and it only locks MYSELF on this phone.</p></div>`;
  }

  function renderSettings() {
    const body = $('#sheet-body');
    if (!drive) {
      body.innerHTML = `<div class="group"><p class="section-label">Google Drive</p><div class="card pad">${statusCard()}</div></div>
        ${workWeekGroup()}${privacyGroup()}${claudeGroup()}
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
      ${workWeekGroup()}
      ${privacyGroup()}
      ${claudeGroup()}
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
        ui.open = el.dataset.key === todayKey() ? periodForNow() : ui.statsPeriod === 'day' ? 'morning' : ui.statsPeriod;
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
      case 'open-note': openDay(el.dataset.key, el.dataset.period); break;
      case 'clear-search': {
        ui.noteQuery = '';
        const q = $('#note-q');
        if (q) { q.value = ''; q.focus(); }
        $('#note-list').innerHTML = noteList();
        el.hidden = true;
        break;
      }
      case 'nudge': openDay(el.dataset.key, el.dataset.period); break;
      case 'nudge-off':
        settings.nudgeOff = el.dataset.key;
        saveSettings();
        el.closest('.nudge').remove();
        break;
      case 'wfh-day': {
        const n = Number(el.dataset.wd);
        const cur = wfhDaysNow();
        const days = cur.includes(n) ? cur.filter((x) => x !== n) : cur.concat(n).sort();
        setWfhDays(days);
        $$('[data-action="wfh-day"]').forEach((b) => b.setAttribute('aria-pressed', String(days.includes(Number(b.dataset.wd)))));
        break;
      }
      case 'lock-toggle': toggleLock(el); break;
      case 'unlock': tryUnlock(); break;
      case 'lock-help': el.hidden = true; $('.lock-help').hidden = false; break;
      case 'lock-reset': resetLock(); break;
      case 'ai-kind':
        settings.aiKind = el.dataset.kind;
        saveSettings();
        refreshClaudeCard();
        break;
      case 'ai-run': runClaude(); break;
      case 'ai-save-key': {
        const input = $('#ai-key');
        const v = input ? input.value.trim() : '';
        if (!v) { aiMsg('Paste your API key first.', 'error'); break; }
        saveClaudeConfig({ key: v });
        renderSettings();
        aiMsg(v.startsWith('sk-ant-') ? 'Saved on this phone.' : 'Saved. (Anthropic API keys usually start with sk-ant-.)', 'ok');
        break;
      }
      case 'ai-remove-key':
        removeClaudeKey();
        renderSettings();
        aiMsg('The key was removed from this phone.');
        break;
      default: break;
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id !== 'ai-model') return;
    saveClaudeConfig({ model: e.target.value });
    aiMsg(`Claude ${modelName(e.target.value)} will write the summaries.`, 'ok');
  });
  view.addEventListener('input', (e) => {
    if (e.target.id === 'note-q') {
      ui.noteQuery = e.target.value;
      $('#note-list').innerHTML = noteList();
      $('.search-x').hidden = !ui.noteQuery;
      return;
    }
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
    if (ev.target.closest && ev.target.closest('.sync-btn, input, textarea, select, .sheet, .sheet-backdrop, .alert-wrap, .lock')) return;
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
    if (lockOn() && !lockEl) markAwake();          // just unlocked: the new version opens without asking again
    location.reload();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      ui.followToday = ui.date === todayKey();
      persist(true);
      if (lockOn() && !isLocked()) { hiddenAt = Date.now(); markAwake(); showLock(true); }
      // the app is being put away: send what's waiting now (if iOS cuts it off, it's sent next time)
      if (connected() && meta.pending.length && drive.tokenValid()) runSync();
      return;
    }
    autoSignIn = true;
    if (lockOn() && !isLocked()) { if (Date.now() - hiddenAt > AWAY) showLock(); else hideLock(); }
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
  if (lockOn()) {
    let awake = 0;
    try { awake = Number(sessionStorage.getItem('myself.awake') || 0); } catch (e) { /* private mode */ }
    if (Date.now() - awake > AWAY) showLock();
  }
  canLock().then((ok) => { lockAvailable = ok; if (sheetOpen) renderSettings(); });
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
