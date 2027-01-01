import { api, isDemo } from '../api.js';
import { RULES, split } from '../rules.js';
import { html, laptopIcon, baht, ask, toast } from '../ui.js';

const DEMO_STUDENT = 1, DEMO_ADMIN = 2; // the sample people in demo.js

let email = ''; // typed on one page, shown on the next
let demoToken = null;

const errorLine = html`<p class="error" role="alert"></p>`;
const field = (name, label, type, auto, more = '') => html`<label class="field">${label}<input id="${name}" name="${name}" type="${type}" autocomplete="${auto}" required maxlength="120" ${more}></label>`;
const mailField = () => html`<label class="field">University email<input id="email" name="email" type="email" autocomplete="username" required maxlength="120" placeholder="student-id@university.ac.th" value="${email}"></label>`;
const welcome = (left, right) => html`<div class="two welcome"><section class="stack hero">${left}</section><section class="card stack">${right}</section></div>`;
const rentKeys = html`<div class="rent" aria-hidden="true">${['R', 'E', 'N', 'T'].map((k) => html`<b>${k}</b>`)}</div>`;

function enter(app, fallback = 'find') {
  const next = app.after || fallback;
  app.after = null;
  app.go(next);
}
const demoEntry = (app) => async (el) => {
  const id = +el.dataset.id;
  await api('demoLogIn', { id });
  if (id === DEMO_ADMIN) app.after = 'admin';
  enter(app);
};

// ---- Shared: Log in ----------------------------------------------------
export async function account(app) {
  if (app.me) return profile(app);
  return {
    view: () => welcome(
      html`${laptopIcon}<h1>Rent a laptop for an hour. Or lend yours.</h1><p>For students of this university only. One account lets you rent and lend.</p>`,
      html`${isDemo ? html`<h2>Try the demo</h2><div class="row"><button class="key go" data-do="demo" data-id="${DEMO_STUDENT}">Enter as a student</button><button class="key" data-do="demo" data-id="${DEMO_ADMIN}">Enter as the admin</button></div><hr>` : ''}
        <form class="stack" data-form="login">${mailField()}${field('password', 'Password', 'password', 'current-password')}${errorLine}<button class="key full ${isDemo ? '' : 'go'}">Log in</button></form>
        <hr><h2>First time here?</h2><p class="small">Sign up with your university email. We send you a link to confirm it is yours.</p><a class="key full" href="#signup">Sign up</a>`),
    do: { demo: demoEntry(app) },
    submit: { async login(form) { await api('logIn', { email: form.email.value, password: form.password.value }); email = ''; enter(app); } },
  };
}

// ---- Sign up, on its own page ------------------------------------------
export async function signUp(app) {
  if (app.me) return profile(app);
  return {
    view: () => welcome(
      html`${rentKeys}<h1>Join with your university email</h1><p>One account lets you rent a laptop and lend yours.</p>`,
      html`<h2>Sign up</h2><form class="stack" data-form="signup">${field('name', 'Your name', 'text', 'name')}${mailField()}${field('password', 'Password, at least 8 characters', 'password', 'new-password', html`minlength="8"`)}${isDemo ? html`<p class="muted small">This is a demo. Use a made-up password, not a real one.</p>` : ''}${errorLine}<button class="key go full">Sign up</button></form><hr><a class="key full" href="#account">I have an account</a>`),
    submit: {
      async signup(form) {
        const typed = form.email.value.trim();
        ({ demoToken = null } = await api('signUp', { name: form.name.value, email: typed, password: form.password.value }));
        email = typed;
        app.go('email');
      },
    },
  };
}

// ---- After signing up --------------------------------------------------
export async function checkEmail(app) {
  if (app.me) return profile(app);
  if (!email) return signUp(app);
  return {
    view: () => welcome(
      html`${rentKeys}<h1>Almost done</h1><p>Confirming your email shows that you are a student here.</p>`,
      html`<h2>Confirm your email</h2>${demoToken ? html`<p>The demo does not send email. Press the button to confirm ${email}.</p><button class="key go full" data-do="confirm">Confirm my email</button>` : html`<p>We sent a link to ${email}. Open it, then log in.</p>`}<a class="key full" href="#account">Back to log in</a>`),
    do: { async confirm() { await api('confirmEmail', { token: demoToken }); demoToken = null; toast('Email confirmed. Log in now.'); app.go('account'); } },
  };
}

// ---- A page that needs an account, opened without one ------------------
export async function gate(app, _, key) {
  const battery = html`<div class="battery" aria-hidden="true"><div><i class="left"></i><i class="left"></i><i class="left"></i><i></i></div></div>`;
  const pages = {
    rentals: [battery, 'My rentals', 'See how much time is left, pay after the owner approves, and report a return.'],
    lending: [laptopIcon, 'My laptops', `List a laptop you are not using. A 4-hour rental earns you ${baht(split(4 * RULES.pricePerHour).owner)}.`],
    admin: [rentKeys, 'Admin', 'Users, laptop problems, transfers and reports. Only an admin can open this page.'],
  };
  const [picture, title, words] = pages[{ pay: 'rentals', list: 'lending', edit: 'lending' }[key] || key];
  const [id, who] = key === 'admin' ? [DEMO_ADMIN, 'the admin'] : [DEMO_STUDENT, 'a student'];
  return {
    view: () => welcome(
      html`${picture}<h1>${title}</h1><p>${words}</p>`,
      html`<h2>Log in to open this page</h2>${isDemo ? html`<button class="key go full" data-do="demo" data-id="${id}">Enter as ${who}</button>` : ''}<a class="key full ${isDemo ? '' : 'go'}" href="#account">Log in</a><a class="key full" href="#signup">Sign up</a>`),
    do: { demo: demoEntry(app) },
  };
}

function profile(app) {
  return {
    view: () => html`<div class="stack wide"><h1>Hello, ${app.me.name}</h1><section class="card stack"><p>${app.me.email}</p><p class="muted">One account lets you rent and lend.</p>
      <div class="row"><button class="key" data-do="logOut">Log out</button>${isDemo ? html`<button class="key danger" data-do="reset">Reset the demo</button>` : ''}</div></section></div>`,
    do: {
      async logOut() { await api('logOut'); toast('Logged out.'); app.go('account'); },
      reset() { ask({ title: 'Reset the demo?', body: html`<p>Everything you did in this browser is removed and the sample data comes back.</p>`, button: 'Yes, reset', danger: true, submit: async () => { await api('demoReset'); app.go('account'); } }); },
    },
  };
}

// The link in the email opens this page.
export async function confirm(app, token) {
  const { email } = await api('confirmEmail', { token });
  return { view: () => html`<div class="card empty"><h1>Email confirmed</h1><p>${email} is ready to use.</p><a class="key go" href="#account">Log in</a></div>` };
}
