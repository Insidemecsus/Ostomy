'use strict';
/* Doctor screens. The first screen lists only patients who need a prescription; everything else is one tap away. */

const patientName = id => (Store.data.patients[id] || {}).name || '—';
const openRequest = pid => Store.data.requests.find(r => r.patientId === pid && r.status === 'pending');

function doctorHeader(title, back) {
  return [
    back ? h('button', { class: 'link', onclick: () => go(back) }, '→ برگشت') : null,
    h('header', { class: 'row between', style: 'margin-bottom:12px' },
      h('h1', null, title),
      back ? null : h('button', { class: 'iconbtn', onclick: logout }, 'خروج')),
  ];
}

function viewPatients() {
  const list = Object.values(Store.data.patients)
    .filter(p => p.name)
    .map(p => ({ p, a: assess(p), req: openRequest(p.id) }))
    .sort((x, y) => RANK[y.a.level] - RANK[x.a.level] || !!y.req - !!x.req);
  return [
    doctorHeader('همه بیماران', 'requests'),
    list.map(({ p, a, req }) => {
      const last = p.events.reduce((m, e) => Math.max(m, e.t), 0);
      return h('button', { class: 'card', style: 'width:100%;text-align:right;display:block', onclick: () => go('patient/' + p.id) },
        h('div', { class: 'row between' }, h('h3', null, LEVEL[a.level][0] + ' ' + p.name), h('span', { class: 'small muted' }, OTYPE[p.otype] || '')),
        h('div', null, 'خروجی ۲۴ ساعت: ', h('b', null, num(a.total)), ' میلی‌لیتر'),
        h('div', { class: 'small muted' }, last ? 'آخرین ثبت: ' + dateText(last) + ' ' + timeText(last) : 'هنوز ثبتی ندارد'),
        h('div', { class: 'tasks' },
          req ? h('span', { class: 'pill ok' }, '📝 درخواست نسخه دارد') : null,
          bagsLow(p) ? h('span', { class: 'pill warn' }, 'کیسه رو به اتمام (' + num(p.bagsLeft) + ')') : null,
          p.sample ? h('span', { class: 'pill' }, 'نمونه') : null));
    }),
    list.some(x => x.p.sample) ? h('button', { class: 'link', onclick: () => {
      if (!confirm('همه بیماران نمونه و درخواست‌هایشان پاک شوند؟')) return;
      Object.values(Store.data.patients).filter(p => p.sample).forEach(p => {
        Store.data.requests = Store.data.requests.filter(r => r.patientId !== p.id);
        delete Store.data.patients[p.id];
      });
      Store.save(); render();
    } }, 'پاک کردن بیماران نمونه') : null,
    list.length ? null : h('div', { class: 'card muted' }, 'هنوز بیماری ثبت‌نام نکرده است.'),
  ];
}

function viewPatient(id) {
  const p = Store.data.patients[id];
  if (!p) return viewPatients();
  const a = assess(p);
  const recent = p.events.slice().sort((x, y) => y.t - x.t).slice(0, 15);
  const warn = field('آستانه دقت (میلی‌لیتر در ۲۴ ساعت)', { value: p.limits.warn, inputmode: 'numeric', maxlength: '4' });
  const red = field('آستانه خطر (میلی‌لیتر در ۲۴ ساعت)', { value: p.limits.red, inputmode: 'numeric', maxlength: '4' });
  const reqs = Store.data.requests.filter(r => r.patientId === id).sort((x, y) => y.t - x.t);
  return [
    doctorHeader('پرونده بیمار', 'patients'),
    h('div', { class: 'status ' + a.level },
      h('h2', null, LEVEL[a.level][0] + ' ' + p.name),
      h('div', null, (OTYPE[p.otype] || '') + (p.surgery ? ' · جراحی: ' + dateText(p.surgery + 'T12:00', { day: 'numeric', month: 'long', year: 'numeric' }) : '') + (p.mrn ? ' · پرونده: ' + p.mrn : '')),
      h('div', { class: 'big' }, num(a.total), h('span', { class: 'small' }, ' میلی‌لیتر در ۲۴ ساعت' + (a.estimated ? ' (شامل تخمین)' : ''))),
      a.red.length || a.yellow.length ? h('ul', null, a.red.concat(a.yellow).map(x => h('li', null, x))) : null,
      p.phone ? h('a', { class: 'btn soft', href: 'tel:' + p.phone }, '📞 تماس با بیمار') : null),
    h('div', { class: 'card' }, h('h3', null, 'خروجی استوما (۷ روز)'), barChart(p, 7, 'out', '#146c5c', p.limits)),
    h('div', { class: 'card' }, h('h3', null, 'مایعات (۷ روز)'), barChart(p, 7, 'fluid', '#2a78d6', null)),
    h('div', { class: 'card' }, h('h3', null, 'آخرین ثبت‌ها'), recent.length ? recent.map(e => {
      const [emo, text] = describe(e);
      return h('div', { class: 'item' }, h('span', { class: 'emo' }, emo), h('div', { class: 'grow' }, text, h('div', { class: 'small muted' }, dateText(e.t) + ' ' + timeText(e.t))));
    }) : h('p', { class: 'muted' }, 'ثبتی نیست.')),
    reqs.length ? [h('h2', null, 'نسخه‌ها'), reqs.map(doctorRequest)] : null,
    h('div', { class: 'card' },
      h('h3', null, 'آستانه هشدار این بیمار'),
      h('p', { class: 'small muted' }, p.otype === 'colo' ? 'برای کولوستومی هشدار بر اساس حجم فعال نیست.' : 'بر اساس نظر بالینی خود تنظیم کنید.'),
      warn.el, red.el,
      h('button', { class: 'btn soft', onclick: () => {
        const w = +latin(warn.get()), r = +latin(red.get());
        if (!(w >= 200 && r > w && r <= 5000)) { toast('آستانه دقت باید کمتر از آستانه خطر باشد (۲۰۰ تا ۵۰۰۰).'); return; }
        p.limits = { warn: w, red: r }; Store.save(); render(); toast('آستانه‌ها ذخیره شد');
      } }, 'ذخیره آستانه‌ها')),
  ];
}

function doctorRequest(r) {
  const p = Store.data.patients[r.patientId] || {};
  const code = field('کد نسخه', { value: r.code || '', class: 'inp ltr', maxlength: '40' });
  const note = field('پیام برای بیمار', { value: r.doctorNote || '', maxlength: '300' });
  const set = (status, msg) => {
    r.status = status; r.doctorNote = note.get(); Store.save(); render(); toast(msg);
  };
  const previous = Store.data.requests.filter(x => x.patientId === r.patientId && x.id !== r.id && (x.status === 'issued' || x.status === 'received')).sort((x, y) => y.t - x.t)[0];
  const row = (k, v) => h('tr', null, h('th', null, k), h('td', null, v || '—'));
  return h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('h3', null, patientName(r.patientId)), h('span', { class: 'pill ' + REQ_STATUS[r.status][1] }, REQ_STATUS[r.status][0])),
    h('table', null, h('tbody', null,
      row('تاریخ درخواست', dateText(r.t)),
      row('شماره پرونده', p.mrn),
      row('موبایل', p.phone ? h('span', { class: 'ltr' }, p.phone) : ''),
      row('بیمه', p.insurance),
      row('اقلام', r.items.map(i => ITEMS[i]).join('، ')),
      row('تعداد', num(r.qty)),
      row('کیسه', [p.brand, BAG_TYPE[p.bagType], p.size ? fa(p.size) + ' میلی‌متر' : ''].filter(Boolean).join(' · ')),
      row('نسخه قبلی', previous ? dateText(previous.t) : 'ندارد'),
      row('توضیح بیمار', r.note))),
    r.status === 'pending' || r.status === 'needs_info' ? [
      h('p'), code.el, note.el,
      h('button', { class: 'btn', onclick: () => {
        if (code.get().length < 3) { toast('کد نسخه را وارد کنید.'); return; }
        r.code = latin(code.get()); set('issued', 'نسخه ثبت شد و برای بیمار نمایش داده می‌شود');
      } }, '✓ تأیید و ثبت کد نسخه'),
      h('button', { class: 'btn line', onclick: () => note.get() ? set('needs_info', 'از بیمار خواسته شد اصلاح کند') : toast('در پیام بنویسید چه چیزی اصلاح شود.') }, 'درخواست اصلاح اطلاعات'),
      h('button', { class: 'link', onclick: () => note.get() ? (confirm('این درخواست رد شود؟') && set('rejected', 'درخواست رد شد')) : toast('دلیل رد را در پیام بنویسید.') }, 'رد درخواست'),
    ] : r.code ? h('div', { class: 'code-box', style: 'margin-top:12px' }, h('b', { class: 'ltr' }, r.code), h('button', { class: 'iconbtn', onclick: () => copyText(r.code) }, 'کپی')) : null);
}

/* one short line per patient; tap it for the details and the code field */
function requestRow(r, label) {
  return h('button', { class: 'card row', style: 'width:100%;text-align:right', onclick: () => go('request/' + r.id) },
    h('span', { class: 'grow' }, h('b', null, patientName(r.patientId)), h('br'),
      h('span', { class: 'small muted' }, num(r.qty) + ' عدد · ' + dateText(r.t))),
    h('span', { class: 'pill ' + REQ_STATUS[r.status][1] }, label || REQ_STATUS[r.status][0]));
}

/* first screen: oldest request first */
function viewRequests() {
  const waiting = Store.data.requests.filter(r => r.status === 'pending').sort((a, b) => a.t - b.t);
  /* running out of bags but has not asked yet */
  const low = Object.values(Store.data.patients).filter(p => p.name && bagsLow(p) && !Store.data.requests.some(r => r.patientId === p.id && (r.status === 'pending' || r.status === 'needs_info' || r.status === 'issued')));
  return [
    doctorHeader('نیاز به نسخه'),
    waiting.map(r => requestRow(r, 'ثبت نسخه')),
    low.map(p => h('button', { class: 'card row', style: 'width:100%;text-align:right', onclick: () => go('patient/' + p.id) },
      h('b', { class: 'grow' }, p.name), h('span', { class: 'pill warn' }, num(p.bagsLeft) + ' کیسه مانده'))),
    waiting.length || low.length ? null : h('div', { class: 'card muted center' }, 'الان کسی منتظر نسخه نیست.'),
    h('div', { class: 'center', style: 'margin-top:20px' },
      h('button', { class: 'link', onclick: () => go('history') }, 'درخواست‌های قبلی'),
      h('button', { class: 'link', style: 'margin-right:18px', onclick: () => go('patients') }, 'همه بیماران')),
  ];
}

function viewRequest(id) {
  const r = Store.data.requests.find(x => x.id === id);
  if (!r) return viewRequests();
  return [doctorHeader('درخواست نسخه', 'requests'), doctorRequest(r)];
}

function viewHistory() {
  const done = Store.data.requests.filter(r => r.status !== 'pending').sort((a, b) => b.t - a.t);
  return [
    doctorHeader('درخواست‌های قبلی', 'requests'),
    done.length ? done.map(r => requestRow(r)) : h('div', { class: 'card muted' }, 'هنوز درخواستی بررسی نشده است.'),
  ];
}
