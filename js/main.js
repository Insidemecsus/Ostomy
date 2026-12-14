'use strict';
/* Login, navigation and start-up.
   DEMO LOGIN ONLY: the 5-digit code is made in the browser and shown on screen.
   A real version must send it by SMS from a server and keep patient data on that server. */

const root = document.getElementById('app');
const login = { role: 'patient', phone: '', code: null, tries: 0 };

function applyZoom() { document.documentElement.style.setProperty('--zoom', Store.data.zoom); }
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
const go = route => { if (location.hash === '#' + route) render(); else location.hash = route; };

function logout() { Store.data.session = null; Store.save(); Object.assign(login, { phone: '', code: null }); closeSheet(); go('login'); }

/* accepts 09.., +968.., +971.. and local numbers */
const cleanPhone = v => latin(v).replace(/[^\d+]/g, '').replace(/^00/, '+');

function finishLogin() {
  if (login.role === 'doctor') {
    Store.data.session = { role: 'doctor' };
    Store.save(); go('requests'); return;
  }
  let p = Object.values(Store.data.patients).find(x => x.phone === login.phone);
  if (!p) {
    p = { id: uid(), name: '', phone: login.phone, mrn: '', otype: 'ileo', capacity: 500, bagType: 'drain', brand: '', size: '', insurance: '', surgery: '', bagsLeft: null, careTeam: '', limits: { ...DEFAULT_LIMITS }, watched: [], events: [] };
    Store.data.patients[p.id] = p;
  }
  Store.data.session = { role: 'patient', id: p.id };
  Store.save();
  go(p.name ? 'home' : 'welcome');
}

function viewLogin() {
  const role = choices([['patient', '🙂 بیمار هستم'], ['doctor', '🩺 پزشک هستم']], login.role, 'grid2', 'opt', v => { login.role = v; login.code = null; render(); });
  const phone = field('شماره موبایل', { type: 'tel', inputmode: 'tel', class: 'inp ltr', maxlength: '16', placeholder: '+968 9xxx xxxx', value: login.phone, autocomplete: 'tel' });
  const err = h('p', { class: 'err', role: 'alert' });
  const send = () => {
    const n = cleanPhone(phone.get());
    if (!/^\+?\d{8,15}$/.test(n)) { err.textContent = 'شماره موبایل را کامل بنویسید.'; return; }
    login.phone = n; login.tries = 0;
    login.code = String(Math.floor(10000 + Math.random() * 90000));
    render();
  };
  let step;
  if (!login.code) {
    phone.input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    step = [phone.el, err, h('button', { class: 'btn', onclick: send }, 'دریافت کد ورود')];
  } else {
    const code = field('کد ۵ رقمی را وارد کنید', { inputmode: 'numeric', class: 'inp code', maxlength: '5', autocomplete: 'one-time-code' });
    const check = () => {
      if (latin(code.get()) === login.code) { login.code = null; finishLogin(); return; }
      if (++login.tries >= 5) { login.code = null; toast('چند بار اشتباه شد. دوباره کد بگیرید.'); render(); return; }
      err.textContent = 'کد درست نیست.';
    };
    code.input.addEventListener('input', () => { if (latin(code.get()).length === 5) check(); });
    step = [
      h('div', { class: 'code-box' }, h('span', null, 'نسخه آزمایشی: کد شما'), h('b', { class: 'ltr' }, login.code)),
      code.el, err,
      h('button', { class: 'btn', onclick: check }, 'ورود'),
      h('button', { class: 'link', onclick: () => { login.code = null; render(); } }, 'تغییر شماره'),
    ];
  }
  return [
    h('div', { class: 'center' },
      h('div', { class: 'plant', style: 'width:130px;margin:0 auto', svg: plantSVG(4) }),
      h('h1', null, 'همراه استومی'),
      h('p', { class: 'muted' }, 'خروجی استوما را ثبت کنید و مراقب کلیه‌هایتان باشید.')),
    role.el,
    h('div', { class: 'card', style: 'margin-top:14px' }, step),
    h('p', { class: 'small muted center' }, 'نسخه آزمایشی است. اطلاعات فقط روی همین دستگاه می‌ماند. اطلاعات واقعی بیمار وارد نکنید.'),
  ];
}

function viewWelcome() {
  return [
    h('h1', null, 'خوش آمدید 🌱'),
    h('p', null, 'چند سؤال کوتاه. بعداً هم می‌توانید تغییر دهید. با ثبت روزانه، دانه شما درخت می‌شود.'),
    profileForm(me(), () => { Store.save(); go('home'); }, 'شروع'),
    h('button', { class: 'btn line', onclick: logout }, 'خروج'),
  ];
}

const PATIENT_VIEWS = { home: viewHome, report: viewReport, learn: viewEducation, lesson: viewLesson, garden: viewGarden, supply: viewSupply, profile: viewProfile, welcome: viewWelcome };
const DOCTOR_VIEWS = { requests: viewRequests, request: viewRequest, history: viewHistory, patients: viewPatients, patient: viewPatient };

function renderNav(view) {
  const nav = document.getElementById('nav');
  const s = Store.data.session;
  nav.hidden = !s || s.role !== 'patient' || view === 'welcome';
  if (nav.hidden) return;
  const item = (route, emo, label) => h('button', { 'aria-current': view === route || (route === 'learn' && view === 'lesson') ? 'page' : null, onclick: () => go(route) }, h('span', { class: 'emo' }, emo), label);
  nav.replaceChildren(
    item('home', '🏠', 'خانه'),
    item('report', '📊', 'گزارش من'),
    h('button', { class: 'add', onclick: quickAdd }, h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), 'ثبت سریع'),
    item('learn', '🎬', 'آموزش'),
    item('supply', '📦', 'کیسه و نسخه'));
}

function render() {
  const [name, arg] = location.hash.slice(1).split('/');
  let s = Store.data.session;
  if (s && s.role === 'patient' && !Store.data.patients[s.id]) s = Store.data.session = null;
  let view = name, fn;
  if (!s) { view = 'login'; fn = viewLogin; }
  else {
    const views = s.role === 'doctor' ? DOCTOR_VIEWS : PATIENT_VIEWS;
    if (!views[view]) view = s.role === 'doctor' ? 'requests' : 'home';
    if (s.role === 'patient' && !me().name) view = 'welcome';
    fn = views[view];
  }
  root.classList.toggle('wide', view === 'learn');
  const y = window.scrollY;
  root.replaceChildren(...[fn(arg)].flat(Infinity).filter(Boolean));
  window.scrollTo(0, render.last === location.hash ? y : 0);
  render.last = location.hash;
  renderNav(view);
}

Store.load();
applyZoom();
window.addEventListener('hashchange', () => { closeSheet(); render(); });
/* another tab (for example the doctor's) changed the data */
window.addEventListener('storage', e => { if (e.key === KEY) { const session = Store.data.session; Store.load(); Store.data.session = session; if (document.getElementById('sheet').hidden) render(); } });
render();
