'use strict';
/* Patient screens: home, daily record, output alarm, trends, education, garden, prescription. */

const me = () => Store.data.patients[Store.data.session.id];
const ITEMS = { bag: 'کیسه', wafer: 'پایه چسب', paste: 'خمیر استومی', ring: 'رینگ', powder: 'پودر استومی', remover: 'پاک‌کننده چسب' };
const BAG_TYPE = { drain: 'تخلیه‌شونده', closed: 'بسته' };

/* ================= saving a record ================= */
function addEvent(ev, message) {
  const p = me();
  const before = assess(p).level;
  const scoreBefore = dayScore(p, dayKey(Date.now()));
  p.events.push({ id: uid(), t: Date.now(), ...ev });
  if (ev.kind === 'change' && p.bagsLeft != null) p.bagsLeft = Math.max(0, p.bagsLeft - 1);
  Store.save();
  closeSheet();
  render();

  const after = assess(p);
  if (after.level === 'red' && (before !== 'red' || ev.kind === 'out' || ev.kind === 'symptom')) return alarm(after);
  if (after.level === 'yellow' && RANK[before] < RANK.yellow) return alarm(after);
  if (dayScore(p, dayKey(Date.now())) > scoreBefore) { cheer(); toast('آفرین! گلدان شما یک قطره آب گرفت 💧'); }
  else toast(message || 'ثبت شد');
}

function removeEvent(id) {
  const p = me();
  const ev = p.events.find(e => e.id === id);
  if (!ev || !confirm('این ثبت پاک شود؟')) return;
  if (ev.kind === 'change' && p.bagsLeft != null) p.bagsLeft++;
  p.events = p.events.filter(e => e.id !== id);
  Store.save(); render();
}

function cheer() {
  ['🌿', '✨', '💧', '🌸', '⭐'].forEach((c, i) => {
    const el = h('span', { class: 'cheer', style: `left:${20 + i * 15}%;animation-delay:${i * 70}ms` }, c);
    document.body.append(el);
    setTimeout(() => el.remove(), 1900);
  });
}

/* ================= the alarm ================= */
function beep(times) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = .25;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + i * .45); o.stop(ctx.currentTime + i * .45 + .28);
    }
    setTimeout(() => ctx.close(), times * 450 + 300);
  } catch (e) { /* no sound on this device: the screen alarm still shows */ }
}

function careCall(p, cls) {
  return p.careTeam
    ? h('a', { class: 'btn ' + (cls || ''), href: 'tel:' + p.careTeam }, '📞 تماس با تیم درمان')
    : h('button', { class: 'btn ' + (cls || ''), onclick: () => { closeSheet(); go('profile'); toast('شماره تیم درمان را اینجا بنویسید.'); } }, '📞 ثبت شماره تیم درمان');
}

function alarm(a) {
  const red = a.level === 'red';
  /* nothing cheerful on top of a warning */
  document.getElementById('toast').hidden = true;
  document.querySelectorAll('.cheer').forEach(el => el.remove());
  beep(red ? 3 : 1);
  if (navigator.vibrate) navigator.vibrate(red ? [400, 200, 400, 200, 400] : 250);
  /* a blocked stoma needs the opposite advice from fluid loss, so it is handled first */
  const blocked = a.symptoms.includes('stopped') || a.symptoms.includes('pain');
  const why = blocked
    ? 'قطع شدن خروجی یا درد شدید شکم می‌تواند نشانه بسته شدن روده باشد. این حالت اورژانسی است.'
    : 'وقتی آب و نمک زیادی از استوما از دست می‌رود، فشار خون پایین می‌آید و کلیه‌ها آسیب می‌بینند.';
  const todo = blocked ? [
    'فوراً با تیم درمان تماس بگیرید یا به اورژانس بروید.',
    'تا پزشک شما را ندیده، غذای جامد نخورید.',
    'داروی ضداسهال یا ملین نخورید.',
  ] : (red ? [
    'همین امروز با تیم درمان تماس بگیرید.',
    'اگر غش کردید، گیج هستید، ۸ ساعت ادرار نداشته‌اید، استفراغ مکرر یا خونریزی زیاد دارید، فوراً به اورژانس بروید.',
  ] : [
    'خروجی، ادرار و مایعات را امروز دقیق ثبت کنید.',
    'اگر ادامه داشت یا حالتان بدتر شد، با تیم درمان تماس بگیرید.',
  ]).concat([
    'اگر پزشک برایتان محلول ORS گفته، آن را جرعه‌جرعه بنوشید.',
    'زیاد آب ساده، چای یا آبمیوه ننوشید، مگر پزشک گفته باشد.',
    'داروی خود را بدون دستور پزشک کم یا زیاد نکنید.',
  ]);
  openSheet([
    h('div', { class: 'alarm-icon', 'aria-hidden': 'true' }, red ? '🚨' : '⚠️'),
    h('h1', { class: 'center' }, red ? 'همین حالا اقدام کنید' : 'دقت کنید'),
    h('div', { class: 'card' }, h('h3', null, 'چه چیزی تغییر کرده؟'), h('ul', null, a.red.concat(a.yellow).map(x => h('li', null, x)))),
    h('div', { class: 'card' }, h('h3', null, 'چرا مهم است؟'), h('p', null, why)),
    h('div', { class: 'card' }, h('h3', null, 'چه کار کنم؟'), h('ul', null, todo.map(x => h('li', null, x)))),
    careCall(me(), red ? 'danger' : ''),
    red ? h('p', { class: 'center small' }, 'اورژانس (آمبولانس): عمان ', h('a', { href: 'tel:9999' }, fa('9999')), ' · امارات ', h('a', { href: 'tel:998' }, fa('998'))) : null,
    h('button', { class: 'btn line', onclick: closeSheet }, 'خواندم'),
  ], 'alarm ' + a.level);
}

/* ================= quick add ================= */
function quickAdd() {
  const tile = (emo, label, fn) => h('button', { class: 'tile', onclick: fn }, h('span', { class: 'emo' }, emo), label);
  openSheet([
    h('h2', null, 'چه چیزی ثبت می‌کنید؟'),
    h('div', { class: 'quick' },
      tile('🛍️', 'تخلیه کیسه', sheetOutput),
      tile('🔄', 'تعویض کیسه', sheetChange),
      tile('🥤', 'مایعات', sheetFluid),
      tile('🚽', 'ادرار', sheetUrine),
      tile('💗', 'حال من', sheetFeel)),
  ]);
}

/* custom number input that accepts Persian or Arabic digits */
const readMl = f => Math.round(+latin(f.input.value));

function bagDrawing(level) {
  const y = 50 - 40 * level;
  return `<svg width="36" height="46" viewBox="0 0 40 52" aria-hidden="true"><clipPath id="c${level * 100}"><rect x="6" y="10" width="28" height="40" rx="14"/></clipPath><rect x="0" y="${y}" width="40" height="52" fill="#c99a4b" clip-path="url(#c${level * 100})"/><rect x="6" y="10" width="28" height="40" rx="14" fill="none" stroke="#56685f" stroke-width="2.5"/><circle cx="20" cy="10" r="7" fill="#fff" stroke="#56685f" stroke-width="2.5"/></svg>`;
}

function sheetOutput() {
  const p = me();
  const cap = p.capacity || 500;
  const exact = field('یا مقدار دقیق (میلی‌لیتر)', { inputmode: 'numeric', maxlength: '4', placeholder: 'مثلاً ۳۰۰' });
  const fill = choices([[.25, '¼'], [.5, '½'], [.75, '¾'], [1, 'پر']].map(([v, l]) => [v, h('span', { svg: bagDrawing(v) }), l, h('small', { class: 'muted' }, '≈ ' + num(Math.round(cap * v)))]),
    null, 'options', 'opt', () => { exact.input.value = ''; });
  exact.input.addEventListener('input', () => fill.el.querySelectorAll('.opt').forEach(b => b.setAttribute('aria-pressed', 'false')));
  const cons = choices(Object.entries(CONS).map(([v, [l, e]]) => [v, h('span', { class: 'emo' }, e), l]), null, 'grid3', 'opt');
  const color = chips(OUT_COLOR, 'normal');
  const err = h('p', { class: 'err', role: 'alert' });
  openSheet([
    h('h2', null, 'کیسه چقدر پر بود؟'), fill.el, exact.el,
    h('h3', null, 'غلظت (اختیاری)'), cons.el,
    h('h3', null, 'رنگ'), color.el, err,
    h('button', { class: 'btn', onclick: () => {
      const typed = exact.get() !== '';
      const pressed = fill.el.querySelector('[aria-pressed="true"]');
      const ml = typed ? readMl(exact) : pressed ? Math.round(cap * +pressed.dataset.v) : 0;
      if (!(ml > 0 && ml <= 3000)) { err.textContent = 'مقدار را انتخاب کنید یا عددی بین ۱ تا ۳۰۰۰ بنویسید.'; return; }
      addEvent({ kind: 'out', ml, est: !typed, cons: cons.get(), color: color.get() });
    } }, 'ثبت تخلیه'),
  ]);
}

function sheetChange() {
  const reason = chips({ routine: 'طبق برنامه', leak: 'نشت', skin: 'سوزش پوست', other: 'دلیل دیگر' }, 'routine');
  openSheet([
    h('h2', null, 'تعویض کیسه'),
    h('p', null, 'تاریخ همین حالا ثبت می‌شود و یک کیسه از موجودی کم می‌شود.'),
    h('h3', null, 'چرا عوض کردید؟'), reason.el,
    h('button', { class: 'btn', onclick: () => addEvent({ kind: 'change', reason: reason.get() }, 'تعویض ثبت شد') }, 'ثبت تعویض'),
  ]);
}

function sheetFluid() {
  const type = chips(FLUIDS, 'water');
  const exact = field('مقدار دیگر (میلی‌لیتر)', { inputmode: 'numeric', maxlength: '4' });
  const save = ml => {
    if (!(ml > 0 && ml <= 3000)) { toast('عددی بین ۱ تا ۳۰۰۰ بنویسید.'); return; }
    addEvent({ kind: 'fluid', ml, type: type.get() });
  };
  openSheet([
    h('h2', null, 'چه نوشیدید؟'), type.el,
    h('div', { class: 'grid3' }, [['☕', 'فنجان', 150], ['🥛', 'لیوان', 250], ['🍶', 'بطری', 500]].map(([e, l, ml]) =>
      h('button', { class: 'opt', onclick: () => save(ml) }, h('span', { class: 'emo' }, e), l, h('small', { class: 'muted' }, num(ml))))),
    h('p'), exact.el,
    h('button', { class: 'btn soft', onclick: () => save(readMl(exact)) }, 'ثبت مقدار دیگر'),
  ]);
}

function sheetUrine() {
  openSheet([
    h('h2', null, 'رنگ ادرار چه بود؟'),
    h('div', { class: 'grid3' }, Object.entries(URINE).map(([v, [l, c]]) =>
      h('button', { class: 'opt', style: `background:${c};color:${v === 'dark' ? '#fff' : 'inherit'}`, onclick: () => addEvent({ kind: 'urine', color: v }) }, l))),
  ]);
}

function sheetFeel() {
  const picked = new Set();
  openSheet([
    h('h2', null, 'امروز حالتان چطور است؟'),
    h('button', { class: 'btn soft', onclick: () => addEvent({ kind: 'ok' }) }, '😊 خوبم، مشکلی ندارم'),
    h('h3', { style: 'margin-top:18px' }, 'یا هر چه دارید انتخاب کنید'),
    h('div', { class: 'options two' }, Object.entries(SYMPTOMS).map(([k, [l, e]]) => h('button', { class: 'opt', 'aria-pressed': 'false', onclick: ev => {
      const on = !picked.has(k);
      on ? picked.add(k) : picked.delete(k);
      ev.currentTarget.setAttribute('aria-pressed', String(on));
    } }, h('span', { class: 'emo' }, e), l))),
    h('button', { class: 'btn', onclick: () => picked.size ? addEvent({ kind: 'symptom', list: [...picked] }) : toast('اول یک مورد را انتخاب کنید.') }, 'ثبت علائم'),
  ]);
}

/* ================= home ================= */
function statusCard(p) {
  const a = assess(p);
  const [dot, title] = LEVEL[a.level];
  const pct = Math.min(100, a.total / a.limits.red * 100);
  return h('section', { class: 'status ' + a.level, 'aria-live': 'polite' },
    h('h2', null, h('span', { 'aria-hidden': 'true' }, dot), title),
    h('div', { class: 'muted small' }, 'خروجی استوما در ۲۴ ساعت گذشته'),
    h('div', { class: 'big' }, a.count ? num(a.total) : '—', h('span', { class: 'small' }, ' میلی‌لیتر' + (a.estimated ? ' (تخمینی)' : ''))),
    p.otype !== 'colo' ? h('div', { class: 'meter', role: 'img', 'aria-label': num(a.total) + ' از ' + num(a.limits.red) }, h('i', { style: `width:${pct}%` })) : null,
    h('div', { class: 'small' }, 'مایعات ' + num(a.fluid) + ' · تخلیه ' + num(a.count) + ' بار · ادرار ' + num(a.urine) + ' بار'),
    a.level === 'red' || a.level === 'yellow' ? h('button', { class: 'btn ' + (a.level === 'red' ? 'danger' : ''), style: 'margin-top:12px', onclick: () => alarm(a) }, 'چه کار کنم؟') : null);
}

function gardenCard(p) {
  const pr = progress(p);
  const st = stageOf(pr.days);
  const t = dayTasks(p, dayKey(Date.now()));
  const next = STAGES[st + 1];
  return h('button', { class: 'garden', onclick: () => go('garden') },
    h('div', { class: 'plant', svg: plantSVG(st) }),
    h('div', { class: 'grow' },
      h('h3', null, 'باغچه من: ' + STAGES[st][1]),
      h('div', { class: 'small' }, '💧 ' + num(pr.drops) + ' قطره · 🔥 ' + num(pr.streak) + ' روز پشت‌سرهم'),
      h('div', { class: 'tasks' }, [['out', 'خروجی'], ['fluid', 'مایعات'], ['feel', 'حال من']].map(([k, l]) => h('span', { class: 'task' + (t[k] ? ' done' : '') }, (t[k] ? '✓ ' : '○ ') + l))),
      next ? h('div', { class: 'small muted' }, num(next[0] - pr.days) + ' روز دیگر تا «' + next[1] + '»') : null));
}

function viewHome() {
  const p = me();
  const hr = new Date().getHours();
  const hello = hr < 12 ? 'صبح بخیر' : hr < 17 ? 'روز بخیر' : 'عصر بخیر';
  const lastChange = p.events.filter(e => e.kind === 'change').sort((a, b) => b.t - a.t)[0];
  const req = myRequests()[0];
  const tile = (emo, label, fn) => h('button', { class: 'tile', onclick: fn }, h('span', { class: 'emo' }, emo), label);
  return [
    h('header', { class: 'row between' },
      h('div', null, h('h1', null, hello + '، ' + p.name), h('div', { class: 'muted small' }, dateText(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('div', { class: 'row', style: 'gap:8px' },
        h('button', { class: 'iconbtn', 'aria-label': 'پرونده و تنظیمات', onclick: () => go('profile') }, '👤'),
        h('button', { class: 'iconbtn', onclick: askLogout }, 'خروج'))),
    statusCard(p),
    h('div', { class: 'quick' },
      tile('🛍️', 'تخلیه کیسه', sheetOutput),
      tile('🔄', 'تعویض کیسه', sheetChange),
      tile('🥤', 'مایعات', sheetFluid)),
    gardenCard(p),
    h('button', { class: 'card row', style: 'width:100%;text-align:right', onclick: () => go('supply') },
      h('span', { style: 'font-size:32px' }, '📦'),
      h('span', { class: 'grow' },
        h('b', null, p.bagsLeft == null ? 'موجودی کیسه ثبت نشده' : num(p.bagsLeft) + ' کیسه باقی مانده'),
        h('br'),
        h('span', { class: 'small muted' }, lastChange ? 'آخرین تعویض: ' + dateText(lastChange.t) : 'هنوز تعویضی ثبت نشده')),
      req && req.status === 'issued' ? h('span', { class: 'pill ok' }, 'نسخه آماده است') : bagsLow(p) ? h('span', { class: 'pill warn' }, 'درخواست نسخه') : null),
    h('button', { class: 'btn line', onclick: () => go('garden') }, '🏅 مدال‌های من'),
  ];
}

/* asks first, so an accidental tap does not sign an elderly patient out */
function askLogout() {
  openSheet([
    h('h2', null, 'از حساب خارج می‌شوید؟'),
    h('p', null, 'ثبت‌های شما پاک نمی‌شود. بعد از خروج می‌توانید به عنوان بیمار یا پزشک وارد شوید.'),
    h('button', { class: 'btn', onclick: logout }, 'بله، خروج'),
    h('button', { class: 'btn line', onclick: closeSheet }, 'نه، بمانم'),
  ]);
}

/* ================= my report ================= */
function describe(e) {
  if (e.kind === 'out') return ['🛍️', 'تخلیه: ' + num(e.ml) + ' میلی‌لیتر' + (e.est ? ' (تخمینی)' : '') + (e.cons ? ' · ' + CONS[e.cons][0] : '') + (e.color && e.color !== 'normal' ? ' · ' + OUT_COLOR[e.color] : '')];
  if (e.kind === 'fluid') return ['🥤', FLUIDS[e.type] + ': ' + num(e.ml) + ' میلی‌لیتر'];
  if (e.kind === 'urine') return ['🚽', 'ادرار ' + URINE[e.color][0]];
  if (e.kind === 'change') return ['🔄', 'تعویض کیسه' + ({ leak: ' (نشت)', skin: ' (سوزش پوست)' }[e.reason] || '')];
  if (e.kind === 'symptom') return ['💗', e.list.map(k => SYMPTOMS[k][0]).join('، ')];
  return ['😊', 'حالم خوب است'];
}

const reportState = { days: 7, day: null };
function viewReport() {
  const p = me();
  const key = reportState.day || dayKey(Date.now());
  const list = eventsOn(p, key).sort((a, b) => b.t - a.t);
  const week = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); week.push(d.getTime()); }
  const withOut = week.map(t => sum(eventsOn(p, dayKey(t), 'out'), e => e.ml)).filter(v => v > 0);
  const range = choices([[7, '۷ روز'], [30, '۳۰ روز']], reportState.days, 'chips', 'chip', v => { reportState.days = v; render(); });
  return [
    h('h1', null, 'گزارش من'),
    range.el,
    h('div', { class: 'card' }, h('h3', null, 'خروجی استوما در روز (میلی‌لیتر)'), barChart(p, reportState.days, 'out', '#146c5c', p.otype === 'colo' ? null : p.limits)),
    h('div', { class: 'card' }, h('h3', null, 'مایعات در روز (میلی‌لیتر)'), barChart(p, reportState.days, 'fluid', '#2a78d6', null)),
    h('div', { class: 'grid2' },
      h('div', { class: 'card center' }, h('div', { class: 'small muted' }, 'میانگین خروجی (۷ روز)'), h('h2', null, withOut.length ? num(Math.round(sum(withOut, x => x) / withOut.length)) : '—')),
      h('div', { class: 'card center' }, h('div', { class: 'small muted' }, 'بیشترین خروجی (۷ روز)'), h('h2', null, withOut.length ? num(Math.max(...withOut)) : '—'))),
    h('h2', null, 'ثبت‌های هر روز'),
    h('div', { class: 'chips scroll' }, week.map(t => h('button', { class: 'chip', 'aria-pressed': String(dayKey(t) === key), onclick: () => { reportState.day = dayKey(t); render(); } }, dateText(t, { weekday: 'short', day: 'numeric' })))),
    h('div', { class: 'card' }, list.length ? list.map(e => {
      const [emo, text] = describe(e);
      return h('div', { class: 'item' }, h('span', { class: 'emo' }, emo), h('div', { class: 'grow' }, text, h('div', { class: 'small muted' }, timeText(e.t))),
        h('button', { class: 'iconbtn', 'aria-label': 'پاک کردن', onclick: () => removeEvent(e.id) }, '🗑'));
    }) : h('p', { class: 'muted' }, 'در این روز چیزی ثبت نشده است.')),
  ];
}

/* ================= education ================= */
const eduState = { cat: 'all', q: '' };
function viewEducation() {
  const p = me();
  const grid = h('div', { class: 'lessons' });
  const draw = () => {
    const found = LESSONS.filter(l => (eduState.cat === 'all' || l.cat === eduState.cat) && (l.title + ' ' + l.steps.join(' ')).includes(eduState.q));
    grid.replaceChildren(...(found.length ? found.map(l => h('button', { class: 'lesson', onclick: () => go('lesson/' + l.id) },
      h('div', { class: 'thumb', style: `background:${CATEGORIES[l.cat][2]}` }, h('span', { 'aria-hidden': 'true' }, l.emo), h('span', { class: 'play' }, '▶'), h('span', { class: 'dur' }, fa(l.length))),
      h('div', { class: 'body' }, h('h3', null, l.title), h('span', { class: 'small muted' }, CATEGORIES[l.cat][0] + (p.watched.includes(l.id) ? ' · ✓ دیده‌اید' : ''))))) : [h('p', { class: 'muted' }, 'چیزی پیدا نشد.')]));
  };
  draw();
  const cats = choices([['all', 'همه']].concat(Object.entries(CATEGORIES).map(([k, v]) => [k, v[1] + ' ' + v[0]])), eduState.cat, 'chips scroll', 'chip', v => { eduState.cat = v; draw(); });
  return [
    h('h1', null, 'آموزش'),
    h('p', { class: 'muted' }, 'ویدیوهای کوتاه. هر وقت خواستید ببینید.'),
    h('input', { class: 'inp', type: 'search', placeholder: '🔍 جستجو', 'aria-label': 'جستجو', value: eduState.q, style: 'margin-bottom:12px', oninput: e => { eduState.q = e.target.value.trim(); draw(); } }),
    cats.el, grid,
  ];
}

function viewLesson(id) {
  const p = me();
  const l = LESSONS.find(x => x.id === id);
  if (!l) return viewEducation();
  const markSeen = () => {
    if (!p.watched.includes(l.id)) { p.watched.push(l.id); Store.save(); cheer(); toast('آفرین! یک آموزش دیدید.'); render(); }
  };
  return [
    h('button', { class: 'link', onclick: () => go('learn') }, '→ همه آموزش‌ها'),
    h('h1', null, l.title),
    l.video
      ? h('video', { class: 'video', src: l.video, controls: true, playsinline: true, preload: 'metadata', onended: markSeen })
      : h('div', { class: 'novideo' }, h('div', { style: 'font-size:48px' }, '🎬'), h('b', null, 'ویدیو هنوز اضافه نشده است'), h('p', { class: 'muted small' }, 'تا آن زمان مراحل را از پایین بخوانید.')),
    h('div', { class: 'card', style: 'margin-top:14px' }, h('ol', { class: 'steps' }, l.steps.map(s => h('li', null, s)))),
    p.watched.includes(l.id) ? h('p', { class: 'center pill ok', style: 'display:block' }, '✓ این آموزش را دیده‌اید') : h('button', { class: 'btn', onclick: markSeen }, '✓ دیدم و یاد گرفتم'),
    h('p', { class: 'small muted' }, 'آموزش عمومی است و جای پرستار استوما یا پزشک را نمی‌گیرد.'),
  ];
}

/* ================= garden ================= */
function viewGarden() {
  const p = me();
  const pr = progress(p);
  const st = stageOf(pr.days);
  const changes = p.events.filter(e => e.kind === 'change').length;
  const badges = [
    ['🌱', 'اولین ثبت', p.events.length > 0],
    ['📅', '۳ روز پشت‌سرهم', pr.best >= 3],
    ['🔥', 'یک هفته کامل', pr.best >= 7],
    ['🏆', 'یک ماه کامل', pr.best >= 30],
    ['💧', '۵۰ قطره', pr.drops >= 50],
    ['🔄', 'اولین تعویض', changes > 0],
    ['🎓', 'اولین آموزش', p.watched.length > 0],
    ['📚', '۵ آموزش', p.watched.length >= 5],
    ['📞', 'شماره تیم درمان', !!p.careTeam],
  ];
  return [
    h('button', { class: 'link', onclick: () => go('home') }, '→ خانه'),
    h('h1', null, 'باغچه من'),
    h('div', { class: 'card center' },
      h('div', { class: 'plant', style: 'width:200px;margin:0 auto', svg: plantSVG(st) }),
      h('h2', null, STAGES[st][1]),
      h('p', null, num(pr.days) + ' روز فعال · ' + num(pr.drops) + ' قطره آب 💧'),
      h('p', { class: 'small muted' }, 'هر روز که دو کار از سه کار (خروجی، مایعات، حال من) را ثبت کنید، گلدان رشد می‌کند. اگر روزی ثبت نکنید، چیزی از دست نمی‌رود.')),
    h('div', { class: 'card' }, h('h3', null, 'مراحل رشد'), h('div', { class: 'stages' }, STAGES.map((s, i) => h('div', { class: i <= st ? 'on' : '' }, h('div', { svg: plantSVG(i) }), s[1])))),
    h('h2', null, 'مدال‌ها'),
    h('div', { class: 'badges' }, badges.map(([e, l, on]) => h('div', { class: 'badge' + (on ? ' on' : '') }, h('b', null, e), l))),
  ];
}

/* ================= bags and prescription ================= */
const myRequests = () => Store.data.requests.filter(r => r.patientId === me().id).sort((a, b) => b.t - a.t);
const REQ_STATUS = { pending: ['در حال بررسی', 'warn'], needs_info: ['نیاز به اصلاح', 'alert'], issued: ['نسخه صادر شد', 'ok'], rejected: ['رد شد', 'alert'], received: ['دریافت شد', 'ok'] };

function requestCard(r, latest) {
  const step = { pending: 1, needs_info: 1, issued: 2, received: 3, rejected: 1 }[r.status];
  const p = me();
  return h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('b', null, 'درخواست ' + dateText(r.t)), h('span', { class: 'pill ' + REQ_STATUS[r.status][1] }, REQ_STATUS[r.status][0])),
    h('p', { class: 'small muted' }, r.items.map(i => ITEMS[i]).join('، ') + ' · تعداد ' + num(r.qty)),
    latest ? h('div', { class: 'progress' }, ['ارسال شد', 'بررسی پزشک', 'صدور نسخه', 'دریافت'].map((s, i) => h('div', { class: i <= step ? 'on' : '' }, s))) : null,
    r.doctorNote ? h('p', null, h('b', null, 'پیام پزشک: '), r.doctorNote) : null,
    r.status === 'issued' ? [
      h('div', { class: 'code-box' }, h('div', null, h('div', { class: 'small' }, 'کد نسخه'), h('b', { class: 'ltr' }, r.code)), h('button', { class: 'iconbtn', onclick: () => copyText(r.code) }, 'کپی')),
      h('button', { class: 'btn soft', onclick: () => {
        r.status = 'received';
        if (r.items.includes('bag')) p.bagsLeft = (p.bagsLeft || 0) + r.qty;
        Store.save(); render(); toast('موجودی کیسه به‌روز شد');
      } }, '✓ کیسه‌ها را دریافت کردم'),
    ] : null,
    r.status === 'needs_info' && latest ? h('button', { class: 'btn', onclick: () => sheetRequest(r) }, 'اصلاح و ارسال دوباره') : null);
}

function viewSupply() {
  const p = me();
  const reqs = myRequests();
  const open = reqs[0] && (reqs[0].status === 'pending' || reqs[0].status === 'needs_info');
  const changes = eventsIn(p, 30 * DAY, 'change');
  let daysLeft = null;
  if (changes.length >= 2 && p.bagsLeft != null) {
    const times = changes.map(e => e.t);
    const perDay = changes.length / Math.max(1, (Date.now() - Math.min(...times)) / DAY);
    daysLeft = Math.floor(p.bagsLeft / perDay);
  }
  return [
    h('h1', null, 'کیسه و نسخه'),
    h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('span', { svg: bagDrawing(.25) }),
        h('div', { class: 'grow' }, h('h3', null, p.brand || 'کیسه من'), h('div', { class: 'small muted' }, (BAG_TYPE[p.bagType] || '') + (p.size ? ' · اندازه ' + fa(p.size) : '') + ' · گنجایش ' + num(p.capacity || 500)))),
      h('div', { class: 'center' }, h('h1', null, p.bagsLeft == null ? '—' : num(p.bagsLeft)), h('div', { class: 'muted' }, 'کیسه باقی مانده' + (daysLeft != null ? ' · حدود ' + num(daysLeft) + ' روز' : ''))),
      bagsLow(p) ? h('p', { class: 'pill warn', style: 'display:block;text-align:center' }, 'کیسه‌ها رو به تمام شدن است') : null,
      h('button', { class: 'link', onclick: () => go('profile') }, 'ویرایش مشخصات و موجودی')),
    open ? h('p', { class: 'muted' }, 'یک درخواست در جریان است. نتیجه همین‌جا نمایش داده می‌شود.') : h('button', { class: 'btn', onclick: () => sheetRequest() }, '📝 درخواست نسخه استومی'),
    reqs.length ? h('h2', null, 'درخواست‌های من') : null,
    reqs.map((r, i) => requestCard(r, i === 0)),
  ];
}

function sheetRequest(old) {
  const p = me();
  const name = field('نام و نام خانوادگی', { value: p.name, maxlength: '60' });
  const mrn = field('شماره پرونده بیمارستان', { value: p.mrn, maxlength: '30' });
  const insurance = field('بیمه', { value: p.insurance, maxlength: '60', placeholder: 'نام بیمه و شماره عضویت' });
  const qty = field('تعداد کیسه', { value: old ? old.qty : 30, inputmode: 'numeric', maxlength: '3' });
  const note = field('توضیح (اختیاری)', { area: true, rows: '2', maxlength: '300', value: old ? old.note : '' });
  const picked = new Set(old ? old.items : ['bag']);
  const err = h('p', { class: 'err', role: 'alert' });
  openSheet([
    h('h2', null, 'درخواست نسخه استومی'),
    name.el, mrn.el, insurance.el,
    h('b', null, 'چه چیزهایی لازم دارید؟'),
    h('div', { class: 'chips' }, Object.entries(ITEMS).map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(picked.has(k)), onclick: ev => {
      picked.has(k) ? picked.delete(k) : picked.add(k);
      ev.currentTarget.setAttribute('aria-pressed', String(picked.has(k)));
    } }, l))),
    qty.el, note.el, err,
    h('button', { class: 'btn', onclick: () => {
      const q = +latin(qty.get());
      if (!name.get() || !mrn.get()) { err.textContent = 'نام و شماره پرونده را بنویسید.'; return; }
      if (!picked.size) { err.textContent = 'حداقل یک وسیله را انتخاب کنید.'; return; }
      if (!(Number.isInteger(q) && q > 0 && q <= 200)) { err.textContent = 'تعداد را بین ۱ تا ۲۰۰ بنویسید.'; return; }
      /* look the records up again: another tab may have reloaded the data while this form was open */
      const now = me();
      Object.assign(now, { name: name.get(), mrn: mrn.get(), insurance: insurance.get() });
      const body = { qty: q, items: [...picked], note: note.get(), status: 'pending', t: Date.now(), doctorNote: '' };
      const existing = old && Store.data.requests.find(r => r.id === old.id);
      if (existing) Object.assign(existing, body); else Store.data.requests.push({ id: uid(), patientId: now.id, ...body });
      Store.save(); closeSheet(); render(); toast('درخواست برای پزشک فرستاده شد');
    } }, 'ارسال برای پزشک'),
  ]);
}

/* ================= profile (also used as the short first-time setup) ================= */
function profileForm(p, onSave, buttonText) {
  const name = field('نام شما', { value: p.name, maxlength: '60' });
  const otype = chips(OTYPE, p.otype || 'unk');
  const surgery = field('تاریخ جراحی (اختیاری)', { type: 'date', value: p.surgery || '' });
  const bagType = chips(BAG_TYPE, p.bagType || 'drain');
  const capacity = field('گنجایش کیسه', { options: { 300: '۳۰۰ میلی‌لیتر', 400: '۴۰۰ میلی‌لیتر', 500: '۵۰۰ میلی‌لیتر', 700: '۷۰۰ میلی‌لیتر' }, value: p.capacity || 500 });
  const brand = field('برند و مدل کیسه (اختیاری)', { value: p.brand, maxlength: '60' });
  const size = field('اندازه استوما به میلی‌متر (اختیاری)', { value: p.size, inputmode: 'numeric', maxlength: '3' });
  const bags = field('چند کیسه در خانه دارید؟', { value: p.bagsLeft == null ? '' : p.bagsLeft, inputmode: 'numeric', maxlength: '3' });
  const team = field('شماره تماس پرستار یا تیم درمان', { value: p.careTeam, type: 'tel', class: 'inp ltr', maxlength: '16', placeholder: '+968 ...' });
  const err = h('p', { class: 'err', role: 'alert' });
  return h('div', { class: 'card' },
    name.el,
    h('b', null, 'نوع استوما'), otype.el, surgery.el,
    h('b', null, 'نوع کیسه'), bagType.el, capacity.el, brand.el, size.el, bags.el, team.el, err,
    h('button', { class: 'btn', onclick: () => {
      if (!name.get()) { err.textContent = 'لطفاً نام خود را بنویسید.'; return; }
      const b = latin(bags.get());
      if (b !== '' && !/^\d+$/.test(b)) { err.textContent = 'تعداد کیسه را با عدد بنویسید.'; return; }
      Object.assign(p, {
        name: name.get(), otype: otype.get(), surgery: surgery.get(), bagType: bagType.get(), capacity: +capacity.get(),
        brand: brand.get(), size: latin(size.get()), bagsLeft: b === '' ? null : +b, careTeam: latin(team.get()).replace(/[^\d+]/g, ''),
      });
      onSave();
    } }, buttonText));
}

function viewProfile() {
  const p = me();
  const zoom = choices([[1, 'معمولی'], [1.15, 'بزرگ'], [1.3, 'خیلی بزرگ']], Store.data.zoom, 'chips', 'chip', v => { Store.data.zoom = v; Store.save(); applyZoom(); });
  return [
    h('h1', null, 'پرونده من'),
    h('h3', null, 'اندازه نوشته'), zoom.el,
    profileForm(p, () => { Store.save(); toast('ذخیره شد'); go('home'); }, 'ذخیره'),
    h('button', { class: 'btn line', onclick: askLogout }, 'خروج از حساب'),
  ];
}
