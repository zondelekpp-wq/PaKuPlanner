/* MaZuZoPlanner – The 60% Planner. Offline, no account, data stays on this device. */
(function () {
'use strict';

const KEY = 'pakuplanner.v1';
const SPEECH = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', zh: 'zh-CN', uk: 'uk-UA', lv: 'lv-LV' };
const ANCHORS = ['coffee', 'breakfast', 'commute', 'lunch', 'evening', 'bedtime', 'grounding', 'own'];
const FAMILY = [
  ['MaZuZoGrounding', 'https://zondelekpp-wq.github.io/PaKuGrounding/', 'fGrounding', 'M12 3v18M5 12H2a10 10 0 0 0 20 0h-3'],
  ['MaZuZoSteps', 'https://zondelekpp-wq.github.io/PaKuSteps/', 'fSteps', 'M4 18h4v-4h4v-4h4V6h4'],
  ['MaZuZoReading', 'https://zondelekpp-wq.github.io/PaKu/', 'fReading', 'M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h7z'],
  ['MaZuZoBraveVoice', 'https://zondelekpp-wq.github.io/PaKuBraveVoice/', 'fBrave', 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3']
];
const APP_URL = 'https://zondelekpp-wq.github.io/PaKuPlanner/';
const ADDON_URL = 'https://zondelekpp-wq.github.io/PaKuBraveVoice/planner-addon/PaKuPlanner-Alarm.apk';
const LINKS = { books: 'https://zondelekpp-wq.github.io/HieronimTyszko/', coffee: 'https://buymeacoffee.com/Hieronim', family: 'https://zondelekpp-wq.github.io/PaKuFamily/' };

/* ---------- state ---------- */
function blank() {
  return {
    v: 1,
    settings: { lang: guessLang(), anchor: '', anchorOwn: '', time: '07:30', start: 'day', weekStart: guessWeekStart(), theme: 'light', accent: 'lavender', yearStart: 1, lastOpen: '', setupDone: false, wake: { on: false, days: 127, sound: true } },
    days: {}, weeks: {}, months: {}, quarters: {}, years: {},
    habits: { names: ['', '', '', '', '', ''], marks: {} },
    lists: { groceries: [], home: [], other: [], joy5: [], joy60: [], joyWeekend: [], forward: [] },
    ideas: []
  };
}
function guessLang() {
  const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return I18N[l] ? l : 'en';
}
function guessWeekStart() {
  const l = navigator.language || 'en-US';
  return /^(en-US|en-CA|es-MX|pt-BR|ja|zh-TW|he|en-PH)/.test(l) ? 0 : 1;
}
let S;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { S = blank(); }
S.settings = Object.assign(blank().settings, S.settings || {});
S.settings.wake = Object.assign({ on: false, days: 127, sound: true }, S.settings.wake || {});
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ } }, 250);
}

const UI = { view: S.settings.setupDone ? null : 'setup', plan: null, date: todayISO(), toast: '', speaking: false, welcome: false };
try { const lo = S.settings.lastOpen; if (lo && S.settings.setupDone && (Math.floor(parse(todayISO()) / 864e5) - Math.floor(parse(lo) / 864e5)) >= 3) UI.welcome = true; } catch (e) {}
S.settings.lastOpen = todayISO(); save();
UI.view = UI.view || 'today';
UI.plan = { day: 'day', week: 'week', month: 'month' }[S.settings.start] || 'week';
if (S.settings.setupDone && S.settings.start !== 'day') UI.view = 'plan';

/* ---------- helpers ---------- */
function t(k, vars) {
  const d = I18N[S.settings.lang] || I18N.en;
  let s = (d[k] !== undefined ? d[k] : I18N.en[k]);
  if (s === undefined) return k;
  if (vars) for (const v in vars) s = s.split('{' + v + '}').join(vars[v]);
  return s;
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parse(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] || 1); }
function todayISO() { return iso(new Date()); }
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
function weekStartOf(s) { const d = parse(s); const ws = S.settings.weekStart; const diff = (d.getDay() - ws + 7) % 7; d.setDate(d.getDate() - diff); return iso(d); }
function weekNo(s) { const ws = weekStartOf(s); const y = parse(ws).getFullYear(); const first = weekStartOf(y + '-01-01'); return Math.round((parse(ws) - parse(first)) / 6048e5) + 1; }
function loc() { return { en: 'en-GB', zh: 'zh-CN', uk: 'uk-UA', lv: 'lv-LV' }[S.settings.lang] || S.settings.lang; }
function fmt(s, o) { return new Intl.DateTimeFormat(loc(), o).format(parse(s)); }
function monthKey(s) { return s.slice(0, 7); }
function ys() { return Number(S.settings.yearStart) || 1; }
function planYear(s) { const d = parse(s); return d.getMonth() + 1 >= ys() ? d.getFullYear() : d.getFullYear() - 1; }
function pyLabel(y) { return ys() === 1 ? String(y) : y + '/' + pad((y + 1) % 100); }
function pyStart(y) { return y + '-' + pad(ys()) + '-01'; }
function addMonths(s, n) { const d = parse(s); d.setDate(1); d.setMonth(d.getMonth() + n); return iso(d); }
function relMonth(s) { return (parse(s).getMonth() + 1 - ys() + 12) % 12; }
function quarterKey(s) { return pyLabel(planYear(s)) + '-Q' + (Math.floor(relMonth(s) / 3) + 1); }
function wdNames(style) {
  const base = parse('2027-01-03'); // a Sunday
  const out = [];
  for (let i = 0; i < 7; i++) { const d = new Date(base); d.setDate(3 + ((i + S.settings.weekStart) % 7)); out.push(new Intl.DateTimeFormat(loc(), { weekday: style }).format(d)); }
  return out;
}
function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S); }
function setPath(path, val) {
  const ks = path.split('.'); let o = S;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = val; save();
}
function day(s) {
  if (!S.days[s]) S.days[s] = { pri: ['', '', ''], priDone: [false, false, false], tasks: [], note: '', water: 0, energy: 0, joy: '', notToday: '', dump: '', chaos: false, anchor: false };
  return S.days[s];
}
function peekDay(s) { return S.days[s]; }
function obj(group, key, def) { if (!S[group][key]) S[group][key] = def(); return S[group][key]; }
function weekObj(k) { return obj('weeks', k, () => ({ top3: ['', '', ''], helped: '', energy: 0, decided: {} })); }
function monthObj(k) { return obj('months', k, () => ({ top3: ['', '', ''], dates: [], habit: '', health: '', joys: [], goals: { sleep: '', movement: '', food: '', calm: '' }, appts: [] })); }
function quarterObj(k) { return obj('quarters', k, () => ({ goal: '', why: '', steps: ['', '', ''], ifthen: ['', ''], closed: '', moved: '', letgo: '' })); }
function yearObj(k) { return obj('years', k, () => ({ big3: ['', '', ''], dates: [] })); }

function fill(d) {
  if (!d) return { pct: 0, win: false };
  const f = [d.pri[0], d.pri[1], d.pri[2]].map(x => !!(x && x.trim()));
  f.push(d.tasks.some(x => x.t && x.t.trim()));
  f.push(!!(d.note && d.note.trim()));
  f.push(d.water > 0); f.push(d.energy > 0); f.push(!!(d.joy && d.joy.trim()));
  const n = f.filter(Boolean).length;
  const pct = Math.round(n / 8 * 100);
  const win = pct >= 60 || (d.chaos && f[0] + f[1] + f[2] > 0);
  return { pct, win };
}
function hasContent(s) { const d = peekDay(s); return !!(d && (d.pri.some(x => x) || d.tasks.length || d.note || d.chaos)); }
function quote(i) { const q = t('quotes'); i = Math.floor(i) || 0; return q[((i % q.length) + q.length) % q.length]; }
function dayIndex(s) { return Math.floor(parse(s) / 864e5); }

/* ---------- icons ---------- */
function ic(p, size) { return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + p + '"></path></svg>'; }
const I = {
  anchor: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="3"></circle><path d="M12 22V8M5 12H2a10 10 0 0 0 20 0h-3"></path></svg>',
  today: ic('M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M9 3v4M15 3v4'),
  plan: ic('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'),
  review: ic('M4 12a8 8 0 1 0 3-6.2M4 4v4h4'),
  lists: ic('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'),
  more: ic('M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z'),
  left: ic('M15 18l-6-6 6-6'), right: ic('M9 18l6-6-6-6'),
  speak: ic('M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13'),
  plus: ic('M12 5v14M5 12h14'), x: ic('M6 6l12 12M18 6L6 18'), check: ic('M5 12l5 5 9-10')
};
function speakBtn(text) { return '<button class="iconbtn" data-act="speak" data-text="' + esc(text) + '" aria-label="' + esc(t('listen')) + '">' + I.speak + '</button>'; }

/* ---------- components ---------- */
function checkRow(path, donePath, value, done, placeholder) {
  return '<div class="row' + (done ? ' done' : '') + '"><input type="checkbox" class="bx" data-path="' + donePath + '"' + (done ? ' checked' : '') + ' aria-label="✓">' +
    '<input type="text" data-path="' + path + '" value="' + esc(value) + '" placeholder="' + esc(placeholder || '') + '"></div>';
}
function textList(path, items, placeholder, checks) {
  let h = '';
  items.forEach((it, i) => {
    h += '<div class="row' + (checks && it.d ? ' done' : '') + '">' + (checks ? '<input type="checkbox" class="bx" data-path="' + path + '.' + i + '.d"' + (it.d ? ' checked' : '') + ' aria-label="✓">' : '<span class="opt"></span>') +
      '<input type="text" data-path="' + path + '.' + i + '.t" value="' + esc(it.t) + '">' +
      '<button class="iconbtn" data-act="del" data-list="' + path + '" data-i="' + i + '" aria-label="✕">' + I.x + '</button></div>';
  });
  h += '<form class="row" data-add="' + path + '"><span class="iconbtn" aria-hidden="true">' + I.plus + '</span><input type="text" name="v" placeholder="' + esc(placeholder) + '" aria-label="' + esc(placeholder) + '"></form>';
  return h;
}
function lines(path, arr, placeholder) {
  return arr.map((v, i) => '<div class="row"><span class="muted small" style="width:16px">' + (i + 1) + '</span><input type="text" data-path="' + path + '.' + i + '" value="' + esc(v) + '" placeholder="' + esc(placeholder || '') + '"></div>').join('');
}
function quoteBlock(i) { const q = quote(i); return '<div class="quote"><div style="flex:1">“' + esc(q[0]) + '”<small>— ' + esc(q[1]) + '</small></div>' + speakBtn(q[0]) + '</div>'; }
function navArrows(act, label) {
  return '<div style="display:flex;align-items:center;gap:4px"><button class="iconbtn" data-act="' + act + '" data-d="-1" aria-label="' + esc(t('prev')) + '">' + I.left + '</button>' +
    '<button class="btn soft" style="min-height:40px;padding:6px 12px;font-size:14px" data-act="' + act + '" data-d="0">' + esc(label || t('todayBtn')) + '</button>' +
    '<button class="iconbtn" data-act="' + act + '" data-d="1" aria-label="' + esc(t('next')) + '">' + I.right + '</button></div>';
}

/* ---------- views ---------- */
function vSetup() {
  const st = S.settings;
  const aLabel = st.anchor === 'own' ? (st.anchorOwn || '…') : (st.anchor ? lc(t('a_' + st.anchor)) : '…');
  let h = '<p class="kicker">' + esc(t('setupKicker')) + '</p><h1 style="margin-top:4px">' + esc(t('chooseAnchor')) + '</h1>' +
    '<p class="muted" style="margin:6px 0 0">' + esc(t('anchorSub')) + '</p>' +
    '<div class="card"><label class="small" for="lang"><b>' + esc(t('language')) + '</b></label><select id="lang" class="field" data-set="lang" style="margin-top:6px">' +
    Object.keys(LANGS).map(k => '<option value="' + k + '"' + (k === st.lang ? ' selected' : '') + '>' + LANGS[k] + '</option>').join('') + '</select></div>' +
    '<div class="grid2" style="margin-top:12px">' + ANCHORS.map(a => '<button class="chip" style="border-radius:14px;min-height:56px" data-act="anchor" data-v="' + a + '" aria-pressed="' + (st.anchor === a) + '">' + esc(t('a_' + a)) + '</button>').join('') + '</div>';
  if (st.anchor === 'own') h += '<input class="field" style="margin-top:8px" data-setting="anchorOwn" value="' + esc(st.anchorOwn) + '" placeholder="' + esc(t('ownPlaceholder')) + '" aria-label="' + esc(t('a_own')) + '">';
  h += '<div class="card tint serif" style="font-size:18px">' + esc(t('anchorSentence', { a: aLabel })) + '</div>' + settingsCore(true) +
    '<div class="card"><h2>' + esc(t('rulesTitle')) + speakBtn(rulesText()) + '</h2>' + rulesHtml() + '</div>' +
    '<button class="btn block" style="margin-top:16px" data-act="finishSetup">' + esc(t('start')) + '</button>';
  return h;
}
function settingsCore(inSetup) {
  const st = S.settings;
  let h = '<div class="card"><label for="time" class="small"><b>' + esc(t('nudge')) + '</b></label>' +
    '<div style="display:flex;gap:8px;margin-top:6px"><input id="time" type="time" class="field" style="flex:1" data-setting="time" value="' + esc(st.time) + '">' +
    '<button class="btn ghost" data-act="ics">' + esc(t('addToCal')) + '</button></div><p class="small muted" style="margin:6px 0 0">' + esc(t('nudgeNote')) + '</p></div>' +
    '<div class="card"><p class="small" style="margin:0 0 8px"><b>' + esc(t('mostly')) + '</b></p><div class="chips">' +
    ['day', 'week', 'month'].map(k => '<button class="chip" data-act="startView" data-v="' + k + '" aria-pressed="' + (st.start === k) + '">' + esc(t('layout' + k[0].toUpperCase() + k.slice(1))) + '</button>').join('') + '</div>' +
    '<p class="small" style="margin:14px 0 8px"><b>' + esc(t('weekStarts')) + '</b></p><div class="chips">' +
    [1, 0].map(k => '<button class="chip" data-act="weekStart" data-v="' + k + '" aria-pressed="' + (st.weekStart === k) + '">' + esc(new Intl.DateTimeFormat(loc(), { weekday: 'long' }).format(parse(k ? '2027-01-04' : '2027-01-03'))) + '</button>').join('') + '</div>' +
    '<label for="ystart" class="small" style="display:block;margin:14px 0 8px"><b>' + esc(t('yearStarts')) + '</b></label><select id="ystart" class="field" data-set="yearStart">' + [1,2,3,4,5,6,7,8,9,10,11,12].map(m => '<option value="' + m + '"' + (m === ys() ? ' selected' : '') + '>' + esc(new Intl.DateTimeFormat(loc(), { month: 'long' }).format(new Date(2027, m - 1, 1))) + '</option>').join('') + '</select>' +
    '<p class="small muted" style="margin:6px 0 0">' + esc(t('yearStartsHint')) + '</p>';
  if (!inSetup) {
    h += '<p class="small" style="margin:14px 0 8px"><b>' + esc(t('language')) + '</b></p><select class="field" data-set="lang">' + Object.keys(LANGS).map(k => '<option value="' + k + '"' + (k === st.lang ? ' selected' : '') + '>' + LANGS[k] + '</option>').join('') + '</select>' +
      '<p class="small" style="margin:14px 0 8px"><b>' + esc(t('theme')) + '</b></p><div class="chips">' + [['light', '☀'], ['dark', '☾'], ['contrast', '◐']].map(k => '<button class="chip" data-act="theme" data-v="' + k[0] + '" aria-pressed="' + (st.theme === k[0]) + '" aria-label="' + k[0] + '">' + k[1] + '</button>').join('') + '</div>' +
      '<p class="small" style="margin:14px 0 8px"><b>' + esc(t('accent')) + '</b></p><div class="chips">' + [['lavender', '#7a5ca8'], ['teal', '#2f7f78'], ['coral', '#b5523a']].map(k => '<button class="chip" data-act="accent" data-v="' + k[0] + '" aria-pressed="' + (st.accent === k[0]) + '"><span aria-hidden="true" style="display:inline-block;width:14px;height:14px;border-radius:50%;background:' + k[1] + ';vertical-align:-2px;margin-right:6px"></span>' + esc(t('ac_' + k[0])) + '</button>').join('') + '</div>';
  }
  return h + '</div>';
}
function lc(x) { return ['de', 'zh'].includes(S.settings.lang) ? x : x.charAt(0).toLowerCase() + x.slice(1); }
function vWake() {
  const w = S.settings.wake;
  const order = S.settings.weekStart === 0 ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
  const names = order.map(i => new Intl.DateTimeFormat(loc(), { weekday: 'short' }).format(parse(addDays('2027-01-04', i))));
  return '<div class="card" id="wake"><h2>' + esc(t('wakeTitle')) + '<span style="flex:1"></span>' + speakBtn(t('wakeBody')) + '</h2><p class="small" style="margin:8px 0 10px">' + esc(t('wakeBody')) + '</p>' +
    '<div class="chips">' + [['1', 'wakeOn'], ['0', 'wakeOff']].map(o => '<button class="chip" data-act="wakeOn" data-v="' + o[0] + '" aria-pressed="' + (w.on === (o[0] === '1')) + '">' + esc(t(o[1])) + '</button>').join('') + '</div>' +
    '<p class="small" style="margin:12px 0 6px"><b>' + esc(t('nudge')) + '</b></p><input type="time" class="field" data-setting="time" value="' + esc(S.settings.time) + '" aria-label="' + esc(t('nudge')) + '">' +
    '<p class="small" style="margin:12px 0 6px"><b>' + esc(t('wakeDays')) + '</b></p><div class="chips">' + order.map((i, k) => '<button class="chip' + (i === 6 ? ' sunchip' : '') + '" data-act="wakeDay" data-v="' + i + '" aria-pressed="' + !!(w.days & (1 << i)) + '">' + esc(names[k]) + '</button>').join('') + '</div>' +
    '<div class="chips" style="margin-top:10px">' + [['1', 'wakeSound'], ['0', 'wakeVibrate']].map(o => '<button class="chip" data-act="wakeSound" data-v="' + o[0] + '" aria-pressed="' + (w.sound === (o[0] === '1')) + '">' + esc(t(o[1])) + '</button>').join('') + '</div>' +
    '<h2 style="margin-top:18px">' + esc(t('wakeAndroid')) + '</h2>' +
    '<p class="small" style="margin:8px 0 6px"><b>' + esc(t('wakeStep1')) + '</b></p><a class="btn soft block" href="' + ADDON_URL + '">' + esc(t('wakeGet')) + '</a>' +
    '<p class="small" style="margin:12px 0 6px"><b>' + esc(t('wakeStep2')) + '</b></p><button class="btn block" data-act="wakeSave">' + esc(t('wakeSave')) + '</button>' +
    '<p class="small muted" style="margin:8px 0 0">' + esc(t('wakeNote')) + '</p>' +
    '<h2 style="margin-top:18px">' + esc(t('wakeIosTitle')) + '</h2><p class="small" style="margin:8px 0">' + esc(t('wakeIos')) + '</p><button class="btn ghost block" data-act="copyUrl">' + esc(t('copyUrl')) + '</button>' +
    '<p class="small muted" style="margin:12px 0 0">' + esc(t('nudgeNote')) + '</p><button class="btn ghost block" style="margin-top:8px" data-act="ics">' + esc(t('addToCal')) + '</button></div>';
}
function rulesText() { return [1, 2, 3, 4, 5, 6].map(i => t('r' + i + 't') + '. ' + t('r' + i)).join(' '); }
function rulesHtml() {
  return [1, 2, 3, 4, 5, 6].map(i => '<div style="display:flex;gap:12px;margin-top:12px"><span style="flex:0 0 30px;height:30px;border-radius:50%;background:var(--surface2);color:var(--deep);display:grid;place-items:center;font-weight:700">' + i + '</span><div><b>' + esc(t('r' + i + 't')) + '</b><div class="small" style="margin-top:2px">' + esc(t('r' + i)) + '</div></div></div>').join('');
}

function welcomeCard() { return '<div class="card tint" role="status"><p class="serif" style="font-size:20px;margin:0 0 4px">' + esc(t('welcomeBack')) + '</p><p class="small" style="margin:0 0 10px">' + esc(t('welcomeBody')) + '</p><button class="btn soft" data-act="welcomeOk">' + esc(t('gotIt')) + '</button></div>'; }
function vDay(s, isToday) {
  const d = day(s); const f = fill(d); const base = 'days.' + s;
  const ring = 'background:conic-gradient(var(--primary) 0 ' + Math.min(f.pct, 100) + '%, var(--border) ' + Math.min(f.pct, 100) + '% 100%)';
  const st = S.settings; const aLabel = st.anchor === 'own' ? st.anchorOwn : (st.anchor ? t('a_' + st.anchor) : '');
  let h = '<div class="datebar"><div><p class="kicker"' + (parse(s).getDay() === 0 ? ' style="color:var(--sun)"' : '') + '>' + esc(t('kickerDay', { wd: fmt(s, { weekday: 'long' }), n: weekNo(s) })) + '</p><h1>' + esc(fmt(s, { day: 'numeric', month: 'long' })) + '</h1></div>' +
    '<div style="text-align:center"><div class="ring" id="ring" style="' + ring + '" role="img" aria-label="' + f.pct + '%"><div>' + f.pct + '%</div></div><div id="winlbl" class="small" style="font-weight:700;color:var(--deep);min-height:20px">' + (f.win ? esc(t('fullWin')) + ' ✓' : '') + '</div></div></div>' +
    navArrows('dayNav');
  if (d.chaos) {
    h += '<div class="win" role="status">' + I.check + '<div style="flex:1">' + esc(t('chaosDone')) + '</div><button class="btn" style="background:var(--on-primary);color:var(--primary);border-color:var(--on-primary);min-height:40px" data-act="chaos" data-v="0">' + esc(t('undo')) + '</button></div>';
  }
  h += '<label class="card tint" style="display:flex;gap:10px;align-items:center;cursor:pointer;padding:10px 14px"><span style="color:var(--deep)">' + I.anchor + '</span><span style="flex:1" class="small"><b>' + esc(aLabel || t('chooseAnchor')) + '</b> · ' + esc(t('anchorDone')) + '</span><input type="checkbox" class="bx" data-path="' + base + '.anchor"' + (d.anchor ? ' checked' : '') + '></label>' +
    '<div class="legend">' + esc(t('legend')) + '</div>' +
    '<div class="card"><h2><span class="must"></span>' + esc(t('top3')) + '<span style="flex:1"></span>' + speakBtn(d.pri.filter(Boolean).join('. ') || t('top3')) + '</h2>' +
    [0, 1, 2].map(i => checkRow(base + '.pri.' + i, base + '.priDone.' + i, d.pri[i], d.priDone[i], (i + 1) + '')).join('') + '</div>';
  if (!d.chaos) {
    h += '<div class="card"><h2><span class="must"></span>' + esc(t('tasks')) + '</h2>' + textList(base + '.tasks', d.tasks, t('addTask'), true) + '</div>' +
      '<div class="card"><h2><span class="must"></span>' + esc(t('note')) + '</h2><input type="text" class="field" style="margin-top:8px" data-path="' + base + '.note" value="' + esc(d.note) + '" placeholder="' + esc(t('notePh')) + '" aria-label="' + esc(t('note')) + '"></div>' +
      '<details class="card dash"' + (d.water || d.energy || d.joy || d.notToday || d.dump ? ' open' : '') + '><summary><span class="opt" style="margin-right:8px"></span>' + esc(t('bonus')) + '</summary>' +
      '<h2 style="margin-top:8px"><span class="opt"></span>' + esc(t('water')) + '</h2><div class="dots" style="margin-top:8px">' + [1, 2, 3, 4, 5, 6, 7, 8].map(n => '<button class="dot" data-act="level" data-path="' + base + '.water" data-v="' + n + '" aria-pressed="' + (d.water >= n) + '" aria-label="' + n + '"></button>').join('') + '</div>' +
      '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('energy')) + '</h2><div class="dots" style="margin-top:8px;align-items:center"><span class="small muted">' + esc(t('low')) + '</span>' + [1, 2, 3, 4, 5].map(n => '<button class="dot" data-act="level" data-path="' + base + '.energy" data-v="' + n + '" aria-pressed="' + (d.energy >= n) + '" aria-label="' + n + '"></button>').join('') + '<span class="small muted">' + esc(t('high')) + '</span></div>' +
      '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('joy')) + '</h2><input type="text" class="field" style="margin-top:8px" data-path="' + base + '.joy" value="' + esc(d.joy) + '" aria-label="' + esc(t('joy')) + '">' +
      '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('notToday')) + '</h2><input type="text" class="field" style="margin-top:8px" data-path="' + base + '.notToday" value="' + esc(d.notToday) + '" aria-label="' + esc(t('notToday')) + '">' +
      '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('doodle')) + '</h2><textarea rows="4" style="margin-top:8px" data-path="' + base + '.dump" aria-label="' + esc(t('doodle')) + '">' + esc(d.dump) + '</textarea></details>' +
      '<button class="btn ghost block" style="margin-top:16px" data-act="chaos" data-v="1">' + esc(t('chaosBtn')) + '</button>';
  }
  h += quoteBlock(dayIndex(s));
  return h;
}

function vWeek(s) {
  const ws = weekStartOf(s); const k = ws; const w = weekObj(k);
  const end = addDays(ws, 6);
  let h = '<div class="datebar"><div><p class="kicker">' + esc(t('week')) + ' ' + weekNo(ws) + '</p><h1 style="font-size:24px">' + esc(fmt(ws, { day: 'numeric', month: 'short' })) + ' – ' + esc(fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })) + '</h1></div></div>' +
    navArrows('weekNav') +
    '<div class="card tint"><h2><span class="must"></span>' + esc(t('weekTop3')) + '</h2>' + lines('weeks.' + k + '.top3', w.top3) + '</div>';
  for (let i = 0; i < 7; i++) {
    const ds = addDays(ws, i); const d = peekDay(ds); const f = fill(d);
    const first = d ? (d.pri.find(x => x) || (d.tasks[0] && d.tasks[0].t) || '') : '';
    const status = d && d.chaos ? t('chaosWin') + ' ✓' : (f.win ? t('fullWin') + ' ✓' : (f.pct ? f.pct + '%' : ''));
    h += '<button class="dayrow' + (parse(ds).getDay() === 0 ? ' sunrow' : '') + (ds === todayISO() ? '" style="border-color:var(--primary);border-width:2px' : '') + '" data-act="openDay" data-v="' + ds + '"><span><b>' + esc(fmt(ds, { weekday: 'short', day: 'numeric' })) + '</b> · <span class="' + (first ? '' : 'muted') + '">' + esc(first || t('nothingYet')) + '</span></span><span class="st">' + esc(status) + '</span></button>';
  }
  h += quoteBlock(Math.floor(dayIndex(ws) / 7) + 3);
  return h;
}

function monthCells(mk) {
  const d1 = parse(mk + '-01'); const lead = (d1.getDay() - S.settings.weekStart + 7) % 7;
  const days = new Date(d1.getFullYear(), d1.getMonth() + 1, 0).getDate();
  return { lead, days };
}
function vMonth(s) {
  const mk = monthKey(s); const m = monthObj(mk); const c = monthCells(mk); const today = todayISO();
  let h = '<div class="datebar"><div><p class="kicker">' + esc(t('quarterN', { n: Math.floor(parse(s).getMonth() / 3) + 1 })) + '</p><h1>' + esc(fmt(mk + '-01', { month: 'long', year: 'numeric' })) + '</h1></div></div>' + navArrows('monthNav') +
    '<div class="cal">' + wdNames('narrow').map(n => '<span class="h">' + esc(n) + '</span>').join('');
  for (let i = 0; i < c.lead; i++) h += '<span class="empty"></span>';
  for (let dn = 1; dn <= c.days; dn++) {
    const ds = mk + '-' + pad(dn); const wd = parse(ds).getDay();
    h += '<button class="' + [wd === 6 ? 'we' : '', wd === 0 ? 'sun' : '', hasContent(ds) ? 'has' : '', ds === today ? 'today' : ''].join(' ') + '" data-act="openDay" data-v="' + ds + '" aria-label="' + esc(fmt(ds, { day: 'numeric', month: 'long' })) + '">' + dn + '</button>';
  }
  h += '</div>' +
    '<div class="card tint"><h2><span class="must"></span>' + esc(t('monthTop3')) + '</h2>' + lines('months.' + mk + '.top3', m.top3) + '</div>' +
    '<div class="card"><h2><span class="must"></span>' + esc(t('importantDates')) + '</h2>' + textList('months.' + mk + '.dates', m.dates, t('datesPh')) + '</div>' +
    '<div class="card"><h2><span class="opt"></span>' + esc(t('habitTrying')) + '</h2><input type="text" class="field" style="margin-top:8px" data-path="months.' + mk + '.habit" value="' + esc(m.habit) + '" aria-label="' + esc(t('habitTrying')) + '">' +
    '<h2 style="margin-top:14px"><span class="opt"></span>' + esc(t('pleasuresPlan')) + '</h2>' + textList('months.' + mk + '.joys', m.joys, t('addItem')) + '</div>' +
    vHabits(mk, c) + quoteBlock(parse(s).getMonth() + 4);
  return h;
}
function vHabits(mk, c) {
  const m = monthObj(mk);
  let h = '<div class="card"><h2><span class="opt"></span>' + esc(t('habits')) + '</h2><div class="habit"><table><thead><tr><th></th>';
  for (let dn = 1; dn <= c.days; dn++) h += '<th>' + dn + '</th>';
  h += '</tr></thead><tbody>';
  S.habits.names.forEach((n, hi) => {
    h += '<tr><td><input type="text" data-path="habits.names.' + hi + '" value="' + esc(n) + '" placeholder="' + esc(t('habitName')) + ' ' + (hi + 1) + '" aria-label="' + esc(t('habitName')) + ' ' + (hi + 1) + '"></td>';
    for (let dn = 1; dn <= c.days; dn++) {
      const ds = mk + '-' + pad(dn); const on = !!(S.habits.marks[ds] && S.habits.marks[ds][hi]);
      h += '<td><button class="hd" data-act="habit" data-d="' + ds + '" data-h="' + hi + '" aria-pressed="' + on + '" aria-label="' + esc((n || t('habitName')) + ' ' + dn) + '"></button></td>';
    }
    h += '</tr>';
  });
  h += '</tbody></table></div><p class="small muted" style="margin:8px 0 0">' + esc(t('gapNotReset')) + '</p>' +
    '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('healthGoals')) + '</h2><div class="grid2" style="margin-top:8px">' +
    ['sleep', 'movement', 'food', 'calm'].map(g => '<label class="small">' + esc(t(g)) + '<input type="text" class="field" style="margin-top:4px" data-path="months.' + mk + '.goals.' + g + '" value="' + esc(m.goals[g]) + '"></label>').join('') + '</div>' +
    '<h2 style="margin-top:16px"><span class="opt"></span>' + esc(t('appointments')) + '</h2>' + textList('months.' + mk + '.appts', m.appts, t('addItem'), true) + '</div>';
  return h;
}
function vQuarter(s) {
  const qk = quarterKey(s); const q = quarterObj(qk); const py = planYear(s); const y = pyLabel(py); const qi = Math.floor(relMonth(s) / 3);
  const months = [0, 1, 2].map(i => addMonths(pyStart(py), qi * 3 + i));
  let h = '<div class="datebar"><div><p class="kicker">' + y + '</p><h1>' + esc(t('quarter')) + ' ' + (qi + 1) + '</h1></div></div>' + navArrows('quarterNav') +
    '<div class="card tint"><h2><span class="must"></span>' + esc(t('quarterGoal')) + '</h2><textarea rows="2" style="margin-top:8px" data-path="quarters.' + qk + '.goal" aria-label="' + esc(t('quarterGoal')) + '">' + esc(q.goal) + '</textarea>' +
    '<p class="small muted" style="margin:10px 0 4px">' + esc(t('why')) + '</p><input type="text" class="field" data-path="quarters.' + qk + '.why" value="' + esc(q.why) + '" aria-label="' + esc(t('why')) + '"></div>' +
    '<div class="card"><h2>' + esc(t('oneStep')) + '</h2>' + months.map((m, i) => '<label class="small" style="display:block;margin-top:10px"><b>' + esc(fmt(m, { month: 'long' })) + '</b><input type="text" class="field" style="margin-top:4px" data-path="quarters.' + qk + '.steps.' + i + '" value="' + esc(q.steps[i]) + '"></label>').join('') + '</div>' +
    '<div class="card"><h2><span class="opt"></span>' + esc(t('ifThen')) + '</h2>' + lines('quarters.' + qk + '.ifthen', q.ifthen) + '</div>' +
    '<div class="card"><h2>' + esc(t('reviewKicker')) + ' · ' + esc(t('quarter')) + '</h2>' +
    [['closed', 'closedCount'], ['moved', 'nextWeek'], ['letgo', 'letGo']].map(p => '<label class="small" style="display:block;margin-top:10px"><b>' + esc(p[0] === 'closed' ? '✓' : t(p[1])) + '</b><textarea rows="2" style="margin-top:4px" data-path="quarters.' + qk + '.' + p[0] + '">' + esc(q[p[0]]) + '</textarea></label>').join('') + '</div>' +
    quoteBlock(6);
  return h;
}
function vYear(s) {
  const py = planYear(s); const y = pyLabel(py); const yo = yearObj(y); const heads = wdNames('narrow');
  let h = '<div class="datebar"><div><p class="kicker">' + esc(t('year')) + '</p><h1>' + y + '</h1></div></div>' + navArrows('yearNav') +
    '<div class="card tint"><h2><span class="must"></span>' + esc(t('big3', { y: y })) + ' <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· ' + esc(t('oneEnough')) + '</span></h2>' + lines('years.' + y + '.big3', yo.big3) + '</div><div class="minis">';
  for (let mi = 0; mi < 12; mi++) {
    const mk = addMonths(pyStart(py), mi).slice(0, 7); const c = monthCells(mk);
    h += '<button class="mini" data-act="openMonth" data-v="' + mk + '-01"><b>' + esc(fmt(mk + '-01', { month: 'short' })) + '</b><span class="g">' + heads.map(x => '<span>' + esc(x) + '</span>').join('');
    for (let i = 0; i < c.lead; i++) h += '<span></span>';
    for (let dn = 1; dn <= c.days; dn++) { const isSun = parse(mk + '-' + pad(dn)).getDay() === 0; h += '<span' + (hasContent(mk + '-' + pad(dn)) ? ' style="color:var(--primary);font-weight:700"' : (isSun ? ' class="sunt"' : '')) + '>' + dn + '</span>'; }
    h += '</span></button>';
  }
  h += '</div><div class="card"><h2><span class="must"></span>' + esc(t('importantDates')) + '</h2>' + textList('years.' + y + '.dates', yo.dates, t('datesPh')) + '</div>' + quoteBlock(py);
  return h;
}
function vPlan() {
  const tabs = ['year', 'quarter', 'month', 'week', 'day'];
  let h = '<h1>' + esc(t('navPlan')) + '</h1><div class="seg" role="group">' + tabs.map(k => '<button data-act="planTab" data-v="' + k + '" aria-pressed="' + (UI.plan === k) + '">' + esc(t(k)) + '</button>').join('') + '</div><div style="margin-top:16px">';
  h += ({ year: vYear, quarter: vQuarter, month: vMonth, week: vWeek, day: vDay })[UI.plan](UI.date);
  return h + '</div>';
}

function vReview() {
  const ws = weekStartOf(UI.date); const w = weekObj(ws); const nextWs = addDays(ws, 7); const nw = weekObj(nextWs);
  let closed = 0; const open = []; let anchors = [];
  for (let i = 0; i < 7; i++) {
    const ds = addDays(ws, i); const d = peekDay(ds);
    anchors.push(!!(d && d.anchor));
    if (!d) continue;
    d.pri.forEach((p, pi) => { if (!p) return; if (d.priDone[pi]) closed++; else open.push({ id: ds + '|p|' + pi, t: p }); });
    d.tasks.forEach((x, ti) => { if (!x.t) return; if (x.d) closed++; else open.push({ id: ds + '|t|' + ti, t: x.t }); });
  }
  const pending = open.filter(o => !w.decided[o.id]);
  let h = '<p class="kicker">' + esc(t('reviewKicker')) + '</p><h1>' + esc(t('yourWeek')) + '</h1>' + navArrows('weekNav', fmt(ws, { day: 'numeric', month: 'short' }) + ' – ' + fmt(addDays(ws, 6), { day: 'numeric', month: 'short' })) +
    '<div class="win" style="flex-direction:column;text-align:center"><span class="big">' + closed + '</span><span>' + esc(t('closedCount')) + '</span></div>' +
    '<div class="card"><h2>' + esc(t('stillOpen')) + '</h2>';
  if (!pending.length) h += '<p class="muted" style="margin:10px 0 0">' + esc(t('allSorted')) + '</p>';
  else {
    const o = pending[0];
    h += '<p style="margin:10px 0;font-size:18px;font-weight:700">' + esc(o.t) + '</p><div class="grid2"><button class="btn" data-act="decide" data-id="' + esc(o.id) + '" data-v="next">' + esc(t('nextWeek')) + '</button><button class="btn ghost" data-act="decide" data-id="' + esc(o.id) + '" data-v="go">' + esc(t('letGo')) + '</button></div>' +
      '<p class="small muted" style="margin:8px 0 0;text-align:center">' + esc(t('letGoNote')) + ' · ' + pending.length + '</p>';
  }
  h += '</div><div class="card"><h2>' + esc(t('helped')) + '</h2><textarea rows="2" style="margin-top:8px" data-path="weeks.' + ws + '.helped" aria-label="' + esc(t('helped')) + '">' + esc(w.helped) + '</textarea>' +
    '<h2 style="margin-top:14px">' + esc(t('energyWeek')) + '</h2><div class="dots" style="margin-top:8px;align-items:center"><span class="small muted">' + esc(t('low')) + '</span>' + [1, 2, 3, 4, 5].map(n => '<button class="dot" data-act="level" data-path="weeks.' + ws + '.energy" data-v="' + n + '" aria-pressed="' + (w.energy >= n) + '" aria-label="' + n + '"></button>').join('') + '<span class="small muted">' + esc(t('high')) + '</span></div>' +
    '<h2 style="margin-top:14px">' + esc(t('anchorDays')) + '</h2><div class="dots" style="margin-top:8px">' + anchors.map((a, i) => '<span class="dot" role="img" aria-label="' + esc(fmt(addDays(ws, i), { weekday: 'short' })) + (a ? ' ✓' : '') + '" style="cursor:default;' + (a ? 'background:var(--primary);border-color:var(--primary)' : '') + '"></span>').join('') + '</div>' +
    '<p class="small muted" style="margin:6px 0 0">' + esc(t('gapNotReset')) + '</p></div>' +
    '<div class="card tint"><h2><span class="must"></span>' + esc(t('nextTop3')) + '</h2>' + lines('weeks.' + nextWs + '.top3', nw.top3) + '</div>' + quoteBlock(2);
  return h;
}

function vLists() {
  const L = S.lists;
  return '<h1>' + esc(t('lists')) + '</h1>' +
    '<div class="card"><h2>' + esc(t('shopping')) + '<span style="flex:1"></span><button class="btn soft" style="min-height:36px;padding:4px 10px;font-size:12px;text-transform:none;letter-spacing:0" data-act="clearDone">' + esc(t('clearDone')) + '</button></h2>' +
    [['groceries', 'groceries'], ['home', 'homePharmacy'], ['other', 'other']].map(c => '<p class="small" style="margin:14px 0 0;color:var(--primary);font-weight:700">' + esc(t(c[1])) + '</p>' + textList('lists.' + c[0], L[c[0]], t('addItem'), true)).join('') + '</div>' +
    '<h1 style="margin-top:24px;font-size:24px">' + esc(t('joyTitle')) + '</h1><p class="muted small" style="margin:4px 0 0">' + esc(t('joyHint')) + '</p>' +
    [['joy5', 'joy5'], ['joy60', 'joy60'], ['joyWeekend', 'joyWeekend'], ['forward', 'lookForward']].map(c => '<div class="card' + (c[0] === 'joy5' ? ' tint' : '') + '"><h2>' + esc(t(c[1])) + '</h2>' + textList('lists.' + c[0], L[c[0]], t('addItem')) + '</div>').join('') +
    '<h1 style="margin-top:24px;font-size:24px">' + esc(t('ideas')) + '</h1><p class="muted small" style="margin:4px 0 0">' + esc(t('ideasHint')) + '</p>' +
    '<form class="card" data-add="ideas"><textarea name="v" rows="3" placeholder="' + esc(t('addIdea')) + '" aria-label="' + esc(t('addIdea')) + '"></textarea><button class="btn block" style="margin-top:8px">' + esc(t('addIdea')) + '</button></form>' +
    S.ideas.map((x, i) => '<div class="card" style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;white-space:pre-wrap">' + esc(x.t) + '<div class="small muted" style="margin-top:4px">' + esc(fmt(x.date, { day: 'numeric', month: 'short', year: 'numeric' })) + '</div></div><button class="iconbtn" data-act="del" data-list="ideas" data-i="' + i + '" aria-label="✕">' + I.x + '</button></div>').join('') +
    quoteBlock(5);
}

function vMore() {
  let h = '<h1>' + esc(t('more')) + '</h1>' +
    '<div class="card family"><h2>' + esc(t('family')) + '</h2><p class="small muted" style="margin:6px 0 4px">' + esc(t('familyHint')) + '</p>' +
    FAMILY.map(f => '<a href="' + f[1] + '" target="_blank" rel="noopener"><span class="ico">' + ic(f[3]) + '</span><span><b>' + f[0] + '</b><br><span class="small muted">' + esc(t(f[2])) + '</span></span></a>').join('') + '</div>' +
    vWake() +
    '<h2 style="margin-top:22px">' + esc(t('settings')) + '</h2>' +
    '<div class="card"><p class="small" style="margin:0 0 8px"><b>' + esc(t('chooseAnchor')) + '</b></p><div class="chips">' + ANCHORS.map(a => '<button class="chip" data-act="anchor" data-v="' + a + '" aria-pressed="' + (S.settings.anchor === a) + '">' + esc(t('a_' + a)) + '</button>').join('') + '</div>' +
    (S.settings.anchor === 'own' ? '<input class="field" style="margin-top:8px" data-setting="anchorOwn" value="' + esc(S.settings.anchorOwn) + '" placeholder="' + esc(t('ownPlaceholder')) + '" aria-label="' + esc(t('a_own')) + '">' : '') + '</div>' +
    settingsCore(false) +
    '<div class="card"><h2>' + esc(t('rulesTitle')) + '<span style="flex:1"></span>' + speakBtn(rulesText()) + '</h2>' + rulesHtml() + '</div>' +
    '<div class="card"><h2>' + esc(t('whyWorks')) + '<span style="flex:1"></span>' + speakBtn(t('whyText') + ' ' + t('whoFor')) + '</h2><p class="small" style="margin:8px 0 0">' + esc(t('whyText')) + '</p><p class="small" style="margin:8px 0 0"><b>' + esc(t('whoFor')) + '</b></p></div>' +
    '<div class="card"><a class="btn soft block" href="' + LINKS.books + '" target="_blank" rel="noopener">' + esc(t('books')) + '</a>' +
    '<a class="btn block" style="margin-top:8px" href="' + LINKS.coffee + '" target="_blank" rel="noopener">☕ ' + esc(t('coffee')) + '</a><p class="small muted" style="margin:8px 0 0;text-align:center">' + esc(t('coffeeNote')) + '</p></div>' +
    '<div class="card"><h2>' + esc(t('backup')) + '</h2><p class="small muted" style="margin:6px 0 10px">' + esc(t('privacyNote')) + '</p><div class="grid2"><button class="btn soft" data-act="export">' + esc(t('exportData')) + '</button><label class="btn soft" style="cursor:pointer">' + esc(t('importData')) + '<input type="file" accept="application/json,.json" data-act="import" class="sr"></label></div></div>' +
    '<details class="card"><summary>' + esc(t('terms')) + '</summary><p class="small" style="margin:8px 0 0">' + esc(t('termsText')) + '</p></details>' +
    '<button class="btn ghost block" style="margin-top:16px;border-color:var(--leaf);color:var(--leaf)" data-act="reset">' + esc(t('resetAll')) + '</button>' +
    '<p class="small muted" style="text-align:center;margin-top:18px">MaZuZoPlanner · <a href="' + LINKS.family + '" target="_blank" rel="noopener" style="color:inherit">MaZuZoFamily</a></p>';
  return h;
}

/* ---------- install ---------- */
let deferredPrompt = null;
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; render(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; render(); });
function installBanner() {
  if (standalone()) return '';
  let h = '<div class="banner"><span style="display:flex;gap:10px;align-items:center">' + I.anchor + '<span><b>' + esc(t('installTitle')) + '</b><br><span class="small" style="opacity:.92">' + esc(t('installBody')) + '</span></span></span>' +
    '<button class="btn" data-act="install">' + esc(deferredPrompt ? t('installNow') : t('install')) + '</button></div>';
  if (UI.installHelp) {
    const order = isIOS ? ['hIos', 'hAndroid', 'hSamsung', 'hDesktop'] : ['hAndroid', 'hSamsung', 'hIos', 'hDesktop'];
    h += '<div class="card tint" style="margin:0;border-radius:0"><p style="margin:0 0 6px"><b>' + esc(t('installSteps')) + '</b></p>' + order.map(k => '<p class="small" style="margin:6px 0">' + esc(t(k)) + '</p>').join('') + '</div>';
  }
  return h;
}

/* ---------- render ---------- */
const appEl = document.getElementById('app');
function render(keepScroll) {
  document.documentElement.lang = S.settings.lang;
  document.documentElement.dataset.theme = S.settings.theme;
  document.documentElement.dataset.accent = S.settings.accent || 'lavender';
  const y = window.scrollY;
  const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.path : null;
  let body;
  if (UI.view === 'setup') body = vSetup();
  else if (UI.view === 'today') body = (UI.welcome ? welcomeCard() : '') + vDay(UI.date, true);
  else if (UI.view === 'plan') body = vPlan();
  else if (UI.view === 'review') body = vReview();
  else if (UI.view === 'lists') body = vLists();
  else body = vMore();
  let h = installBanner() + '<main>' + body + '</main>';
  if (UI.view !== 'setup') {
    h += '<nav class="tabs" aria-label="Main"><div class="in">' + [['today', 'navToday'], ['plan', 'navPlan'], ['review', 'navReview'], ['lists', 'navLists'], ['more', 'navMore']].map(n => '<button data-act="go" data-v="' + n[0] + '"' + (UI.view === n[0] ? ' aria-current="page"' : '') + '>' + I[n[0]] + esc(t(n[1])) + '</button>').join('') + '</div></nav>';
  }
  if (UI.toast) h += '<div class="toast" role="status">' + esc(UI.toast) + '</div>';
  appEl.innerHTML = h;
  if (keepScroll) window.scrollTo(0, y);
  if (focused) { const el = appEl.querySelector('[data-path="' + focused + '"]'); if (el) el.focus(); }
}
function toast(msg) { UI.toast = msg; render(true); setTimeout(() => { UI.toast = ''; render(true); }, 2600); }
function go(view) { UI.view = view; if (view === 'today') UI.date = todayISO(); render(); window.scrollTo(0, 0); }

/* ---------- live updates without full re-render ---------- */
function refreshRing() {
  const m = /^days\.(\d{4}-\d{2}-\d{2})\./.exec(lastPath || '');
  const ring = document.getElementById('ring'); if (!ring || !m) return;
  const f = fill(S.days[m[1]]); const p = Math.min(f.pct, 100);
  ring.style.background = 'conic-gradient(var(--primary) 0 ' + p + '%, var(--border) ' + p + '% 100%)';
  ring.firstChild.textContent = f.pct + '%'; ring.setAttribute('aria-label', f.pct + '%');
  document.getElementById('winlbl').textContent = f.win ? t('fullWin') + ' ✓' : '';
}
let lastPath = '';
appEl.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.path && el.type !== 'checkbox') { lastPath = el.dataset.path; ensureFor(el.dataset.path); setPath(el.dataset.path, el.value); refreshRing(); }
  if (el.dataset.setting) { S.settings[el.dataset.setting] = el.value; save(); if (el.dataset.setting === 'anchorOwn') { const c = appEl.querySelector('.card.tint.serif'); if (c) c.textContent = t('anchorSentence', { a: el.value || '…' }); } }
});
function ensureFor(path) { const m = /^days\.(\d{4}-\d{2}-\d{2})/.exec(path); if (m) day(m[1]); }
appEl.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'checkbox' && el.dataset.path) { lastPath = el.dataset.path; ensureFor(el.dataset.path); setPath(el.dataset.path, el.checked); render(true); return; }
  if (el.dataset.set === 'lang') { S.settings.lang = el.value; save(); render(true); return; }
  if (el.dataset.set === 'yearStart') { S.settings.yearStart = Number(el.value) || 1; save(); render(true); return; }
  if (el.dataset.act === 'import' && el.files[0]) {
    const r = new FileReader();
    r.onload = () => { try { const data = JSON.parse(r.result); if (!data || !data.settings) throw 0; S = Object.assign(blank(), data); save(); toast(t('imported')); } catch (err) { toast(t('importFail')); } };
    r.readAsText(el.files[0]);
  }
});
appEl.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target; const path = f.dataset.add; const v = (f.elements.v.value || '').trim(); if (!v) return;
  if (path === 'ideas') S.ideas.unshift({ t: v, date: todayISO() });
  else { ensureFor(path); const arr = getPath(path) || []; arr.push({ t: v, d: false }); setPath(path, arr); }
  save(); render(true);
  const again = appEl.querySelector('form[data-add="' + path + '"] [name=v]'); if (again) again.focus();
});

appEl.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.act, v = el.dataset.v;
  switch (a) {
    case 'go': go(v); break;
    case 'anchor': S.settings.anchor = v; save(); render(true); break;
    case 'startView': S.settings.start = v; save(); render(true); break;
    case 'weekStart': S.settings.weekStart = Number(v); save(); render(true); break;
    case 'theme': S.settings.theme = v; save(); render(true); break;
    case 'accent': S.settings.accent = v; save(); render(true); break;
    case 'welcomeOk': UI.welcome = false; render(true); break;
    case 'finishSetup': S.settings.setupDone = true; save(); UI.plan = { day: 'day', week: 'week', month: 'month' }[S.settings.start]; go(S.settings.start === 'day' ? 'today' : 'plan'); break;
    case 'planTab': UI.plan = v; render(); break;
    case 'dayNav': UI.date = v === '0' ? todayISO() : addDays(UI.date, Number(el.dataset.d)); render(); break;
    case 'weekNav': UI.date = el.dataset.d === '0' ? todayISO() : addDays(UI.date, 7 * Number(el.dataset.d)); render(); break;
    case 'monthNav': { if (el.dataset.d === '0') UI.date = todayISO(); else { const d = parse(UI.date); d.setDate(1); d.setMonth(d.getMonth() + Number(el.dataset.d)); UI.date = iso(d); } render(); break; }
    case 'quarterNav': { if (el.dataset.d === '0') UI.date = todayISO(); else { const d = parse(UI.date); d.setDate(1); d.setMonth(d.getMonth() + 3 * Number(el.dataset.d)); UI.date = iso(d); } render(); break; }
    case 'yearNav': { if (el.dataset.d === '0') UI.date = todayISO(); else { UI.date = addMonths(pyStart(planYear(UI.date)), 12 * Number(el.dataset.d)); } render(); break; }
    case 'openDay': UI.date = v; if (UI.view === 'plan') UI.plan = 'day'; render(); window.scrollTo(0, 0); break;
    case 'openMonth': UI.date = v; UI.plan = 'month'; render(); window.scrollTo(0, 0); break;
    case 'level': { ensureFor(el.dataset.path); const cur = getPath(el.dataset.path) || 0; const n = Number(v); setPath(el.dataset.path, cur === n ? n - 1 : n); lastPath = el.dataset.path; render(true); break; }
    case 'habit': { const ds = el.dataset.d, hi = Number(el.dataset.h); const m = S.habits.marks[ds] || [false, false, false, false, false, false]; m[hi] = !m[hi]; S.habits.marks[ds] = m; save(); el.setAttribute('aria-pressed', m[hi]); break; }
    case 'del': { const arr = getPath(el.dataset.list); arr.splice(Number(el.dataset.i), 1); save(); render(true); break; }
    case 'clearDone': ['groceries', 'home', 'other'].forEach(k => { S.lists[k] = S.lists[k].filter(x => !x.d); }); save(); render(true); break;
    case 'chaos': { const d = day(UI.date); d.chaos = v === '1'; save(); render(); window.scrollTo(0, 0); break; }
    case 'decide': {
      const ws = weekStartOf(UI.date); const w = weekObj(ws); const id = el.dataset.id; w.decided[id] = v;
      if (v === 'next') { const p = id.split('|'); const src = S.days[p[0]]; const txt = p[1] === 'p' ? src.pri[+p[2]] : src.tasks[+p[2]].t; day(addDays(ws, 7)).tasks.push({ t: txt, d: false }); }
      save(); render(true); break;
    }
    case 'speak': speak(el.dataset.text); break;
    case 'ics': downloadICS(); break;
    case 'install': if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(() => { deferredPrompt = null; render(); }); } else { UI.installHelp = !UI.installHelp; render(true); } break;
    case 'wakeOn': S.settings.wake.on = v === '1'; save(); render(true); break;
    case 'wakeSound': S.settings.wake.sound = v === '1'; save(); render(true); break;
    case 'wakeDay': S.settings.wake.days ^= (1 << Number(v)); save(); render(true); break;
    case 'wakeSave': { const w = S.settings.wake; const tm = (S.settings.time || '07:30').split(':');
      location.href = w.on ? 'pakuplanner://set?on=1&h=' + Number(tm[0]) + '&m=' + Number(tm[1]) + '&d=' + w.days + '&s=' + (w.sound ? 1 : 0) : 'pakuplanner://set?on=0'; break; }
    case 'copyUrl': try { navigator.clipboard.writeText(APP_URL).then(() => toast(t('copied'))); } catch (err) { toast(APP_URL); } break;
    case 'export': exportData(); break;
    case 'reset': if (window.confirm(t('confirmReset'))) { S = blank(); try { localStorage.removeItem(KEY); } catch (err) {} UI.view = 'setup'; render(); } break;
  }
});

/* ---------- speech, calendar, backup ---------- */
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const syn = window.speechSynthesis;
  if (syn.speaking) { syn.cancel(); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH[S.settings.lang] || 'en-GB'; u.rate = 0.95;
  const v = syn.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  syn.speak(u);
}
function download(name, data, type) {
  const blob = new Blob([data], { type }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
}
function downloadICS() {
  const tm = (S.settings.time || '07:30').replace(':', '') + '00';
  const d = todayISO().replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MaZuZoFamily//The 60% Planner//EN', 'BEGIN:VEVENT', 'UID:60-planner-' + Date.now() + '@pakufamily', 'DTSTAMP:' + stamp,
    'DTSTART:' + d + 'T' + tm, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'SUMMARY:' + t('calTitle'), 'DESCRIPTION:' + t('calDesc') + ' https://zondelekpp-wq.github.io/PaKuPlanner/',
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + t('calTitle'), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  download('60-planner-reminder.ics', ics, 'text/calendar');
}
function exportData() { download('60-planner-backup-' + todayISO() + '.json', JSON.stringify(S), 'application/json'); }

/* ---------- start ---------- */
try {
  const qs = new URLSearchParams(location.search);
  if (qs.get('from') === 'alarm' && S.settings.setupDone) { UI.view = 'today'; UI.date = todayISO(); setTimeout(() => toast(t('alarmHello')), 300); history.replaceState(null, '', location.pathname); }
} catch (e) {}
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = () => {};
render();
})();
