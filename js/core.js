'use strict';
/* Shared helpers, storage, alert rules and the garden. */

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const fa = v => String(v).replace(/\d/g, d => FA_DIGITS[d]);
const num = v => Number(v).toLocaleString('fa-IR');
const latin = s => String(s).replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d)).replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const DAY = 864e5;

const pad = n => String(n).padStart(2, '0');
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const dateText = (t, o) => new Intl.DateTimeFormat('fa-IR-u-ca-gregory', o || { day: 'numeric', month: 'long' }).format(new Date(t));
const timeText = t => new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(t));

/* h('div', {class:'card', onclick: fn}, child, ...) - text is always inserted as text, never as HTML. */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'svg') el.innerHTML = v; /* only for the drawings built in this app */
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
  return el;
}

/* ---------- storage (this device only) ---------- */
const KEY = 'hamrah.v1';
const Store = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { this.data = null; }
    if (!this.data || !this.data.patients) { this.data = { patients: {}, requests: [], session: null, zoom: 1 }; seedSamples(this.data); }
    this.save();
  },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); }
    catch (e) { toast('ذخیره روی این دستگاه انجام نشد.'); }
  },
};

/* Default 24-hour thresholds, taken from the earlier prototype. The doctor can change them per patient.
   They need approval by the clinical team before real use. */
const DEFAULT_LIMITS = { warn: 800, red: 2000 };

const OTYPE = { ileo: 'ایلئوستومی', colo: 'کولوستومی', unk: 'نمی‌دانم' };
const SYMPTOMS = {
  thirst: ['تشنگی زیاد', '🥵', false],
  dizzy: ['سرگیجه هنگام ایستادن', '😵‍💫', false],
  weak: ['ضعف و بی‌حالی', '😩', false],
  cramp: ['گرفتگی عضلات', '🦵', false],
  lessUrine: ['کم شدن ادرار', '🚱', false],
  nausea: ['تهوع', '🤢', false],
  faint: ['غش یا سیاهی رفتن چشم', '😵', true],
  vomit: ['استفراغ مکرر', '🤮', true],
  pain: ['درد یا نفخ شدید شکم', '😣', true],
  stopped: ['قطع شدن خروجی استوما', '⛔', true],
};
const URINE = { light: ['روشن', '#f7f0b0'], yellow: ['زرد', '#eccb3c'], dark: ['تیره', '#a8741a'] };
const CONS = { watery: ['آبکی', '💧'], loose: ['شل', '🥣'], thick: ['غلیظ', '🍯'] };
const OUT_COLOR = { normal: 'معمولی', black: 'سیاه', blood: 'خونی' };
const FLUIDS = { water: 'آب', ors: 'محلول ORS', other: 'نوشیدنی دیگر' };

const eventsIn = (p, ms, kind) => p.events.filter(e => e.kind === kind && e.t > Date.now() - ms);
const eventsOn = (p, key, kind) => p.events.filter(e => (!kind || e.kind === kind) && dayKey(e.t) === key);
const sum = (arr, f) => arr.reduce((s, x) => s + (+f(x) || 0), 0);

/* Looks at the last 24 hours. level: none | green | yellow | red */
function assess(p) {
  const out = eventsIn(p, DAY, 'out');
  const urine = eventsIn(p, DAY, 'urine');
  const symptoms = [...new Set(eventsIn(p, DAY, 'symptom').flatMap(e => e.list))];
  const total = sum(out, e => e.ml);
  const fluid = sum(eventsIn(p, DAY, 'fluid'), e => e.ml);
  const limits = p.limits || DEFAULT_LIMITS;
  const useVolume = p.otype !== 'colo';
  const red = [], yellow = [];

  if (useVolume && total >= limits.red) red.push('خروجی استوما در ۲۴ ساعت گذشته به ' + num(total) + ' میلی‌لیتر رسیده است.');
  else if (useVolume && total > limits.warn) yellow.push('خروجی استوما در ۲۴ ساعت گذشته از ' + num(limits.warn) + ' میلی‌لیتر بیشتر شده است.');

  const dark = urine.some(e => e.color === 'dark');
  if (dark) yellow.push('ادرار تیره ثبت شده است.');
  if (out.some(e => e.color === 'blood')) red.push('در خروجی استوما خون ثبت شده است.');
  if (out.some(e => e.color === 'black')) red.push('خروجی سیاه ثبت شده است.');
  symptoms.forEach(k => { const s = SYMPTOMS[k]; if (s) (s[2] ? red : yellow).push('علامت ثبت‌شده: ' + s[0]); });

  /* high output or dark urine together with dizziness suggests low blood pressure from fluid loss */
  if (symptoms.includes('dizzy') && (dark || (useVolume && total > limits.warn))) red.push('سرگیجه همراه با کم‌آبی می‌تواند نشانه افت فشار خون باشد.');

  const any = eventsIn(p, DAY, 'out').length || fluid || urine.length || symptoms.length || eventsIn(p, DAY, 'ok').length;
  const level = red.length ? 'red' : yellow.length ? 'yellow' : any ? 'green' : 'none';
  return { level, total, fluid, count: out.length, urine: urine.length, red, yellow, limits, symptoms, estimated: out.some(e => e.est) };
}

const LEVEL = {
  none: ['⚪', 'امروز هنوز چیزی ثبت نشده', ''],
  green: ['🟢', 'تا اینجا هشداری نیست', 'ok'],
  yellow: ['🟡', 'دقت کنید', 'warn'],
  red: ['🔴', 'همین حالا اقدام کنید', 'alert'],
};
const RANK = { none: 0, green: 1, yellow: 2, red: 3 };

/* ---------- bags ---------- */
const bagsLow = p => p.bagsLeft != null && p.bagsLeft <= 5;

/* ---------- garden: grows with days of recording, never with low output or heavy drinking ---------- */
function dayTasks(p, key) {
  const ev = eventsOn(p, key);
  return {
    out: ev.some(e => e.kind === 'out'),
    fluid: ev.some(e => e.kind === 'fluid'),
    feel: ev.some(e => e.kind === 'symptom' || e.kind === 'ok'),
  };
}
const dayScore = (p, key) => Object.values(dayTasks(p, key)).filter(Boolean).length;
function progress(p) {
  const keys = [...new Set(p.events.map(e => dayKey(e.t)))];
  const active = new Set(keys.filter(k => dayScore(p, k) >= 2));
  let streak = 0;
  const d = new Date();
  if (!active.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (active.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  [...active].sort().forEach(k => {
    const t = new Date(k + 'T12:00').getTime();
    run = prev && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  });
  const drops = sum(keys, k => dayScore(p, k));
  return { days: active.size, streak, best, drops };
}
const STAGES = [[0, 'دانه'], [1, 'جوانه'], [3, 'نهال'], [7, 'بوته'], [14, 'درخت'], [30, 'درخت پرگل']];
const stageOf = days => STAGES.reduce((s, x, i) => (days >= x[0] ? i : s), 0);
function plantSVG(st) {
  const leaf = '#2fa463';
  const pot = '<path d="M38 88h44l-6 24H44z" fill="#b9764f"/><rect x="34" y="82" width="52" height="9" rx="4" fill="#a5643f"/>';
  const art = [
    '<ellipse cx="60" cy="82" rx="16" ry="4" fill="#6b4f3a"/><circle cx="60" cy="78" r="5" fill="#3b2b1d"/>',
    `<path d="M60 84V62" stroke="${leaf}" stroke-width="4" stroke-linecap="round"/><path d="M60 66c-14-2-20-10-20-16 12 0 20 6 20 16zM60 66c14-2 20-10 20-16-12 0-20 6-20 16z" fill="${leaf}"/>`,
    `<path d="M60 84V42" stroke="${leaf}" stroke-width="4" stroke-linecap="round"/><path d="M60 72c-16-2-22-11-22-18 13 0 22 7 22 18zM60 72c16-2 22-11 22-18-13 0-22 7-22 18zM60 52c-13-2-18-9-18-15 11 0 18 6 18 15zM60 52c13-2 18-9 18-15-11 0-18 6-18 15z" fill="${leaf}"/>`,
    `<path d="M60 84V56" stroke="#8a6b4a" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="52" r="20" fill="${leaf}"/><circle cx="46" cy="64" r="11" fill="${leaf}"/><circle cx="74" cy="64" r="11" fill="${leaf}"/>`,
    `<path d="M60 84V50" stroke="#8a6b4a" stroke-width="8" stroke-linecap="round"/><circle cx="60" cy="36" r="24" fill="${leaf}"/><circle cx="41" cy="50" r="16" fill="${leaf}"/><circle cx="79" cy="50" r="16" fill="${leaf}"/>`,
  ];
  let body = art[Math.min(st, 4)];
  if (st >= 5) body += '<g fill="#e0657a"><circle cx="50" cy="30" r="5"/><circle cx="72" cy="28" r="5"/><circle cx="60" cy="46" r="5"/><circle cx="40" cy="52" r="4.5"/><circle cx="80" cy="52" r="4.5"/></g>';
  return `<svg viewBox="0 0 120 116" aria-hidden="true">${pot}${body}</svg>`;
}

/* ---------- small UI pieces ---------- */
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}
function openSheet(content, cls) {
  const s = document.getElementById('sheet');
  s.replaceChildren(h('div', { class: 'sheet ' + (cls || ''), role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'row between' }, h('span'), h('button', { class: 'iconbtn', 'aria-label': 'بستن', onclick: closeSheet }, '✕')),
    content));
  s.hidden = false;
}
function closeSheet() { const s = document.getElementById('sheet'); s.hidden = true; s.replaceChildren(); }

/* a group of choice buttons; get() returns the chosen value */
function choices(list, initial, cls, itemCls, onPick) {
  let value = initial;
  const box = h('div', { class: cls, role: 'group' });
  list.forEach(([v, ...label]) => box.append(h('button', {
    type: 'button', class: itemCls, 'aria-pressed': String(v === value), 'data-v': v,
    onclick: () => {
      value = v;
      box.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
      if (onPick) onPick(v);
    },
  }, ...label)));
  return { el: box, get: () => value };
}
const chips = (map, initial, onPick) => choices(Object.entries(map), initial, 'chips', 'chip', onPick);

function field(label, attrs) {
  const input = h(attrs.options ? 'select' : attrs.area ? 'textarea' : 'input', { class: 'inp', ...attrs, options: null, area: null },
    attrs.options ? Object.entries(attrs.options).map(([v, t]) => h('option', { value: v }, t)) : null);
  if (attrs.value != null) input.value = attrs.value;
  return { el: h('label', { class: 'field' }, h('span', null, label), input), input, get: () => input.value.trim() };
}

function copyText(text) {
  const done = () => toast('کپی شد');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => toast('کپی نشد. دستی یادداشت کنید.'));
  else toast('کپی نشد. دستی یادداشت کنید.');
}

/* one series per chart; dashed lines mark the alert thresholds; tap a bar for its value; the table repeats the numbers */
function barChart(p, days, kind, color, limits) {
  const data = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    data.push({ t: d.getTime(), v: sum(eventsOn(p, dayKey(d), kind), e => e.ml) });
  }
  const W = 340, H = 170, L = 38, B = 22, T = 14;
  const max = Math.max(500, ...data.map(x => x.v), limits ? limits.red : 0) * 1.05;
  const y = v => T + (H - T - B) * (1 - v / max);
  const step = (W - L) / days, bw = Math.min(28, step - 3);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار روزانه">`;
  for (let i = 0; i <= 2; i++) {
    const v = Math.round(max / 2 * i / 100) * 100;
    svg += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ebe5"/><text x="${L - 4}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  }
  data.forEach((d, i) => {
    const x = L + i * step + (step - bw) / 2, top = y(d.v), base = y(0), r = Math.min(4, (base - top), bw / 2);
    if (d.v > 0) svg += `<path d="M${x} ${base}V${top + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${base}z" fill="${color}"/>`;
    if (days <= 7 || i % 5 === 0) svg += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${dateText(d.t, days <= 7 ? { weekday: 'short' } : { day: 'numeric' })}</text>`;
  });
  if (limits) [[limits.warn, '#c77700'], [limits.red, '#a81f17']].forEach(([v, c]) => {
    svg += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  });
  data.forEach((d, i) => { svg += `<rect class="hit" data-i="${i}" x="${L + i * step}" y="${T}" width="${step}" height="${H - T - B}"/>`; });
  svg += '</svg>';

  const tip = h('div', { class: 'tip', hidden: true });
  const chart = h('div', { class: 'chart', svg });
  chart.append(tip);
  const show = e => {
    const i = e.target.dataset && e.target.dataset.i;
    if (i == null) return;
    const d = data[+i];
    tip.textContent = dateText(d.t) + ': ' + num(d.v) + ' میلی‌لیتر';
    tip.style.left = Math.min(80, Math.max(20, (L + (+i + .5) * step) / W * 100)) + '%';
    tip.hidden = false;
  };
  chart.addEventListener('pointerover', show);
  chart.addEventListener('click', show);
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });

  return h('div', null, chart,
    limits ? h('p', { class: 'small muted' }, 'خط‌چین نارنجی: دقت (' + num(limits.warn) + ')، خط‌چین قرمز: خطر (' + num(limits.red) + ')') : null,
    h('details', null, h('summary', null, 'دیدن عددها'),
      h('table', null, h('tbody', null, data.slice().reverse().map(d => h('tr', null, h('td', null, dateText(d.t)), h('td', null, num(d.v) + ' میلی‌لیتر')))))));
}

/* ---------- sample patients so the doctor panel is not empty on first open ---------- */
function seedSamples(data) {
  const ago = hours => Date.now() - hours * 36e5;
  const make = (id, name, extra, events) => {
    data.patients[id] = { id, name, phone: '', mrn: 'نمونه', otype: 'ileo', capacity: 500, bagType: 'drain', brand: '', size: '', insurance: '', surgery: '', bagsLeft: 20, limits: { ...DEFAULT_LIMITS }, watched: [], sample: true, ...extra, events: events.map(e => ({ id: uid(), ...e })) };
  };
  make('s1', 'بیمار نمونه ۱', { bagsLeft: 3 }, [
    { kind: 'out', t: ago(2), ml: 600, cons: 'watery' }, { kind: 'out', t: ago(7), ml: 750, cons: 'watery' },
    { kind: 'out', t: ago(14), ml: 800, cons: 'watery' }, { kind: 'symptom', t: ago(3), list: ['dizzy', 'thirst'] },
    { kind: 'urine', t: ago(5), color: 'dark' },
  ]);
  make('s2', 'بیمار نمونه ۲', {}, [
    { kind: 'out', t: ago(3), ml: 450, cons: 'loose' }, { kind: 'out', t: ago(10), ml: 500, cons: 'loose' }, { kind: 'fluid', t: ago(4), ml: 250, type: 'ors' },
  ]);
  make('s3', 'بیمار نمونه ۳', {}, [
    { kind: 'out', t: ago(4), ml: 250, cons: 'thick' }, { kind: 'fluid', t: ago(2), ml: 500, type: 'water' }, { kind: 'ok', t: ago(2) },
    { kind: 'out', t: ago(30), ml: 300, cons: 'thick' },
  ]);
  data.requests.push({ id: uid(), patientId: 's1', t: ago(20), status: 'pending', qty: 30, items: ['bag', 'paste'], note: '' });
}
