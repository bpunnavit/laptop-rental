import { api, isDemo } from '../api.js';
import { html, laptopIcon, ask, toast } from '../ui.js';

const DEMO_STUDENT = 1, DEMO_ADMIN = 2; // the sample people in demo.js

// ---- Shared: Log in and sign up ----------------------------------------
export async function account(app) {
  if (app.me) return profile(app);
  let mode = 'login'; // login, signup or sent
  let email = '';
  let demoToken;
  const inside = async () => { const next = app.after || 'find'; app.after = null; app.go(next); };
  const field = (name, label, type, auto, more = '') => html`<label class="field">${label}<input id="${name}" name="${name}" type="${type}" autocomplete="${auto}" required maxlength="120" ${more}></label>`;
  const mail = () => html`<label class="field">University email<input id="email" name="email" type="email" autocomplete="username" required maxlength="120" placeholder="student-id@university.ac.th" value="${email}"></label>`;
  const error = html`<p class="error" role="alert"></p>`;
  const views = {
    login: () => html`<form class="stack" data-form="login">${mail()}${field('password', 'Password', 'password', 'current-password')}${error}<button class="key full ${isDemo ? '' : 'go'}">Log in</button></form>
      <hr><h2>First time here?</h2><p class="small">Sign up with your university email. We send you a link to confirm it is yours.</p><button class="key full" id="to-signup" data-do="signup">Sign up</button>`,
    signup: () => html`<h2>Sign up</h2><form class="stack" data-form="signup">${field('name', 'Your name', 'text', 'name')}${mail()}${field('password', 'Password, at least 8 characters', 'password', 'new-password', html`minlength="8"`)}${isDemo ? html`<p class="muted small">This is a demo. Use a made-up password, not a real one.</p>` : ''}${error}<button class="key go full">Sign up</button></form><button class="link" data-do="login">I have an account</button>`,
    sent: () => html`<h2>Confirm your email</h2>${demoToken ? html`<p>The demo does not send email. Press the button to confirm ${email}.</p><button class="key go full" data-do="confirm">Confirm my email</button>` : html`<p>We sent a link to ${email}. Open it, then log in here.</p>`}<button class="link" data-do="login">Back to log in</button>`,
  };
  return {
    view: () => html`<div class="two welcome"><section class="stack">${laptopIcon}<h1>Rent a laptop for an hour. Or lend yours.</h1><p>For students of this university only. One account lets you rent and lend.</p></section>
      <section class="card stack">${isDemo && mode === 'login' ? html`<h2>Try the demo</h2><div class="row"><button class="key go" data-do="demo" data-id="${DEMO_STUDENT}">Enter as a student</button><button class="key" data-do="demo" data-id="${DEMO_ADMIN}">Enter as the admin</button></div><hr>` : ''}${views[mode]()}</section></div>`,
    do: {
      signup() { mode = 'signup'; app.draw(); }, login() { mode = 'login'; app.draw(); },
      async demo(el) { await api('demoLogIn', { id: +el.dataset.id }); if (+el.dataset.id === DEMO_ADMIN) app.after = 'admin'; return inside(); },
      async confirm() { await api('confirmEmail', { token: demoToken }); mode = 'login'; app.draw(); toast('Email confirmed. Log in now.'); },
    },
    submit: {
      async login(form) { await api('logIn', { email: form.email.value, password: form.password.value }); return inside(); },
      async signup(form) {
        email = form.email.value.trim();
        ({ demoToken } = await api('signUp', { name: form.name.value, email, password: form.password.value }));
        mode = 'sent'; app.draw();
      },
    },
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
