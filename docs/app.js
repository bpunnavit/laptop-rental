// Picks the screen for the address (#find, #laptop-3, #rentals, ...) and draws it.
import { api, isDemo } from './api.js';
import { RULES } from './rules.js';
import { html, laptopIcon, toast } from './ui.js';
import { find, details, rentals, pay } from './screens/renter.js';
import { lending, listing } from './screens/owner.js';
import { account, signUp, checkEmail, confirm, gate } from './screens/account.js';
import { admin } from './screens/admin.js';
import { leave, arrive } from './motion.js';

const SCREENS = {
  find: [find, 'find', 'Find a laptop'], laptop: [details, 'find', 'Laptop details'],
  rentals: [rentals, 'rentals', 'My rentals'], pay: [pay, 'rentals', 'Payment'],
  lending: [lending, 'lending', 'My laptops'], list: [listing, 'lending', 'List a laptop'], edit: [listing, 'lending', 'Edit laptop'],
  account: [account, 'account', 'Account'], signup: [signUp, 'account', 'Sign up'], email: [checkEmail, 'account', 'Confirm your email'], confirm: [confirm, 'account', 'Confirm email'],
  admin: [admin, 'admin', 'Admin'],
};
const LOGIN_FIRST = ['rentals', 'pay', 'lending', 'list', 'edit', 'admin'];
const TABS = [['find', 'Find a laptop'], ['rentals', 'My rentals'], ['lending', 'My laptops'], ['account', 'Account']];

const ICONS = {
  find: html`<circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 5 5"/>`,
  rentals: html`<rect x="2" y="5.5" width="14" height="9" rx="2"/><path d="M18.5 9v2M5.5 8.5v3M9 8.5v3"/>`,
  lending: html`<rect x="4" y="4" width="12" height="8.5" rx="1.5"/><path d="M1.5 16h17"/>`,
  account: html`<circle cx="10" cy="6.5" r="3.5"/><path d="M3 18c.5-4 3.5-5.5 7-5.5s6.500 1.500 7 5.500"/>`,
  admin: html`<path d="M10 2 3.500 4.500V10c0 4 2.700 6.500 6.500 8 3.800-1.500 6.500-4 6.500-8V4.500z"/><path d="m7 9.800 2.200 2.200L13 8"/>`,
};
// Rentals run during the campus day, in Thailand time.
function openText() {
  const hour = new Date(Date.now() + 7 * 3600e3).getUTCHours();
  return hour >= RULES.openHour && hour < RULES.closeHour ? `Open until ${RULES.closeHour}:00` : `Opens at ${RULES.openHour}:00`;
}

const main = document.getElementById('main');
const nav = document.getElementById('nav');
let screen = null;
let run = 0;
let drawn = '';
let place = 0; // where the open page sits in the menu
export const app = { me: null, after: null, go, draw, reload: () => open(false) };

function go(name) { location.hash === '#' + name ? open() : (location.hash = name); }

function draw() {
  const next = String(screen.view());
  if (next === drawn) return;
  drawn = next;
  const id = document.activeElement?.id;
  main.innerHTML = next;
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}

async function open(fresh = true) {
  const mine = ++run;
  const [name, arg] = location.hash.slice(1).split(/-(.*)/);
  const key = Object.hasOwn(SCREENS, name) ? name : 'find';
  let [build, tab, title] = SCREENS[key];
  let next;
  const to = [...TABS.map(([id]) => id), 'admin'].indexOf(tab);
  const direction = to < place ? -1 : 1;
  const left = fresh && screen ? leave(main, direction) : null;
  try {
    app.me = await api('me');
    if (!app.me && LOGIN_FIRST.includes(key)) {
      app.after = location.hash.slice(1);
      build = gate;
    }
    next = await build(app, arg, key);
  } catch (e) {
    next = { view: () => html`<div class="card empty"><h1>That did not work</h1><p>${e.message}</p><a class="key" href="#find">Find a laptop</a></div>` };
  }
  await left;
  if (mine !== run) return; // a newer page was opened meanwhile
  screen = next;
  if (fresh) drawn = '';
  document.title = `${title} · Laptop Rental`;
  nav.innerHTML = html`<nav aria-label="Main"><a class="brand" href="#find"><span>${laptopIcon}</span><b>Laptop Rental<small>From ${RULES.pricePerHour} THB an hour</small></b></a><p class="hours">${openText()}</p>${[...TABS, ...(app.me?.admin ? [['admin', 'Admin']] : [])].map(([id, label]) => html`<a class="tab" href="#${id}" ${tab === id ? html`aria-current="page"` : ''}><svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[id]}</svg>${label}${app.me?.todo[id] ? html`<em aria-label="${app.me.todo[id]} waiting for you">${app.me.todo[id]}</em>` : ''}<i></i></a>`)}</nav>`;
  draw();
  if (fresh) { place = to; scrollTo(0, 0); arrive(main, nav, direction); main.focus({ preventScroll: true }); }
}

// Buttons say data-do="name"; fields say data-change="name".
async function handle(group, name, el) {
  try { await screen?.[group]?.[name]?.(el); } catch (e) {
    toast(e.message);
    if (e.status === 409) open(false);
    if (e.status === 401) go('account');
  }
}
main.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (el) handle('do', el.dataset.do, el); });
main.addEventListener('change', (e) => {
  const photo = e.target.closest('[data-photo]');
  if (photo) return handle('do', 'photo', photo);
  const el = e.target.closest('[data-change]');
  if (el) handle('change', el.dataset.change, el);
});
main.addEventListener('input', () => screen?.input?.());
main.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button:not([type=button])');
  const error = form.querySelector('.error');
  button.disabled = true;
  error.textContent = '';
  try { await screen.submit[form.dataset.form](form); } catch (err) { error.textContent = err.message; }
  button.disabled = false;
});

document.getElementById('foot').textContent = isDemo
  ? 'Demo with sample students and laptops. What you do is saved only in this browser, and no real money moves.'
  : 'Test version. Payments are not connected yet, so no real money moves.';
addEventListener('hashchange', () => open());
// Status pages follow what the other side does.
setInterval(() => { if (screen?.live && !document.hidden && !document.querySelector('dialog[open]')) open(false); }, isDemo ? 5000 : 20000);
open();
