// Everything the marketplace can do. This file knows nothing about the page or
// the database: it is given a store, a clock and a mail function. The demo runs
// it in the browser and server.js runs the same code for the shared website.
import { RULES, today, at, addDays, weekday, isDate, split, hourText } from './rules.js';

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (message, status) => { throw new Problem(message, status); };

const HOLDS_HOURS = ['waiting', 'approved', 'paid', 'inuse'];
const MAX_PHOTO = 400_000;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));

async function hashPassword(password, salt) {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 600_000 }, key, 256);
  return hex(bits);
}

const text = (value, name, max, required = true) => {
  const v = typeof value === 'string' ? value.trim() : '';
  if (required && !v) fail(`${name} is missing.`);
  if (v.length > max) fail(`${name} is too long. Keep it under ${max} characters.`);
  return v;
};
const oneOf = (value, list, name) => (list.includes(value) ? value : fail(`Choose a ${name} from the list.`));
const photo = (value, name) =>
  typeof value === 'string' && value.length < MAX_PHOTO && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)
    ? value
    : fail(`Add a photo: ${name}.`);

export function createCore({ store, now = Date.now, sendConfirmation, adminEmail = '' }) {
  const users = () => store.all('users');
  const laptops = () => store.all('laptops').filter((l) => !l.deleted);
  const bookings = () => store.all('bookings');
  const user = (id) => store.get('users', id);
  const laptop = (id) => store.get('laptops', id);

  // Some states follow from the clock, so they are worked out when read.
  const stateOf = (b) => {
    if ((b.status === 'waiting' || b.status === 'approved') && now() >= at(b.date, b.start)) return 'expired';
    if (b.status === 'paid' && now() >= at(b.date, b.start + b.hours)) return 'missed';
    return b.status;
  };
  const takenHours = (laptopId, date) => {
    const taken = new Set();
    for (const b of bookings()) {
      if (b.laptopId === laptopId && b.date === date && HOLDS_HOURS.includes(stateOf(b)))
        for (let h = b.start; h < b.start + b.hours; h++) taken.add(h);
    }
    return taken;
  };
  const isFree = (l, date, hour, taken) =>
    l.days.includes(weekday(date)) && hour >= l.from && hour < l.until && !taken.has(hour) && at(date, hour) > now();
  const freeHours = (l, date) => {
    const taken = takenHours(l.id, date);
    const free = [];
    for (let h = RULES.openHour; h < RULES.closeHour; h++) if (isFree(l, date, h, taken)) free.push(h);
    return free;
  };
  const checkDate = (date) => {
    const first = today(now());
    if (!isDate(date) || date < first || date > addDays(first, RULES.daysAhead)) fail('Pick a day in the next two weeks.');
    return date;
  };
  const checkSpan = (start, hours) => {
    if (!Number.isInteger(start) || !Number.isInteger(hours) || hours < 1 || start < RULES.openHour || start + hours > RULES.closeHour)
      fail('Pick hours between 9:00 and 18:00.');
  };

  // Listings made before the processor field existed still show one.
  const chip = (l) => {
    if (l.cpu) return l.cpu;
    const intel = /\bi([3579])\b/i.exec(l.model), amd = /ryzen (\d)/i.exec(l.model);
    return intel ? `Intel Core i${intel[1]}` : amd ? `AMD Ryzen ${amd[1]}` : '';
  };
  const title = (l) => `${l.model}, ${l.memory} RAM`;
  const showLaptop = (l, me) => ({
    id: l.id, title: title(l), model: l.model, cpu: chip(l), memory: l.memory, system: l.system, screen: l.screen,
    storage: l.storage, gpu: l.gpu, charger: l.charger, days: l.days, from: l.from, until: l.until,
    place: l.place, notes: l.notes, price: l.price, mine: !!me && l.ownerId === me.id,
  });
  const showBooking = (b) => {
    const l = laptop(b.laptopId);
    return {
      id: b.id, laptopId: l.id, title: title(l), model: l.model, system: l.system, gpu: l.gpu, place: l.place, date: b.date, start: b.start,
      hours: b.hours, state: stateOf(b), price: b.price, deposit: b.deposit, total: b.price * b.hours + b.deposit,
      depositTo: b.depositTo, refunded: !!b.refunded, endsAt: at(b.date, b.start + b.hours),
      canPickUp: stateOf(b) === 'paid' && now() >= at(b.date, b.start) - RULES.pickupEarlyMinutes * 60e3,
    };
  };
  const showMe = (u) => u && { id: u.id, name: u.name, email: u.email, admin: u.admin };

  const need = (me) => me || fail('Log in first.', 401);
  const needAdmin = (me) => (need(me).admin ? me : fail('Only an admin can do this.', 403));
  const myRental = (me, id, ...states) => {
    const b = store.get('bookings', id);
    if (!b || b.renterId !== need(me).id) fail('That rental was not found.', 404);
    if (!states.includes(stateOf(b))) fail('This rental has changed. Check its status and try again.', 409);
    return b;
  };
  const myLending = (me, id, ...states) => {
    const b = store.get('bookings', id);
    if (!b || laptop(b.laptopId).ownerId !== need(me).id) fail('That request was not found.', 404);
    if (!states.includes(stateOf(b))) fail('This request has changed. Check its status and try again.', 409);
    return b;
  };
  const myLaptop = (me, id) => {
    const l = laptop(id);
    if (!l || l.deleted || l.ownerId !== need(me).id) fail('That laptop was not found.', 404);
    return l;
  };
  const save = (b, changes) => store.put('bookings', Object.assign(b, changes));

  const actions = {
    // ---- Account -------------------------------------------------------
    // `todo` feeds the small numbers in the menu.
    me: (me) => me && {
      ...showMe(me),
      todo: {
        rentals: bookings().filter((b) => b.renterId === me.id && stateOf(b) === 'approved').length,
        lending: bookings().filter((b) => laptop(b.laptopId).ownerId === me.id && ['waiting', 'returned'].includes(stateOf(b))).length,
        admin: me.admin ? bookings().filter((b) => ['problem', 'missed'].includes(stateOf(b))).length : 0,
      },
    },

    async signUp(_, { name, email, password }) {
      name = text(name, 'Your name', 60);
      email = text(email, 'Email', 120).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Check the email address.');
      const domain = email.split('@')[1];
      if (!RULES.emailEndings.some((e) => domain === e || domain.endsWith('.' + e)))
        fail(`Use your university email. It ends in ${RULES.emailEndings.map((e) => '.' + e).join(' or ')}.`);
      if (typeof password !== 'string' || password.length < 8 || password.length > 200)
        fail('Use a password with at least 8 characters.');
      const salt = randomHex(16);
      const hash = await hashPassword(password, salt);
      const old = users().find((u) => u.email === email);
      if (old?.confirmed) fail('This email already has an account. Log in instead.', 409);
      const token = randomHex();
      // An unconfirmed sign-up can be redone: only the newest link works.
      const u = {
        ...(old || {}), email, name, salt, hash, token, confirmed: false, suspended: false,
        admin: !!adminEmail && email === adminEmail.toLowerCase(), createdAt: now(),
      };
      old ? store.put('users', u) : store.add('users', u);
      return (await sendConfirmation(u, token)) || {};
    },

    confirmEmail(_, { token }) {
      const u = typeof token === 'string' && token.length > 20 && users().find((x) => x.token === token);
      if (!u) fail('This link was already used or is out of date. Sign up again to get a new one.');
      store.put('users', { ...u, confirmed: true, token: null });
      return { email: u.email };
    },

    // The caller turns the returned user id into a session.
    async logIn(_, { email, password }) {
      const u = users().find((x) => x.email === String(email).trim().toLowerCase());
      // Hash even when there is no such user, so timing gives nothing away.
      const hash = await hashPassword(String(password).slice(0, 200), u?.salt || 'none');
      if (!u || hash !== u.hash) fail('Email or password is wrong.', 401);
      if (!u.confirmed) fail('Open the link in your email first, then log in.', 403);
      if (u.suspended) fail('This account is suspended. Contact the admin.', 403);
      return { userId: u.id };
    },

    // ---- Renter --------------------------------------------------------
    search(me, { date, start, hours, place, system = '', bigMemory = false, gpu = false }) {
      checkDate(date);
      checkSpan(start, hours);
      oneOf(place, RULES.places, 'place');
      const far = (l) => Math.abs(RULES.places.indexOf(l.place) - RULES.places.indexOf(place));
      return laptops()
        .filter((l) => !user(l.ownerId).suspended)
        .filter((l) => !system || l.system.startsWith(system))
        .filter((l) => !bigMemory || parseInt(l.memory) >= 16)
        .filter((l) => !gpu || l.gpu)
        .map((l) => ({ ...showLaptop(l, me), photo: l.photos.front, free: freeHours(l, date) }))
        .filter((l) => Array.from({ length: hours }, (_, i) => start + i).every((h) => l.free.includes(h)))
        .sort((a, b) => far(a) - far(b) || a.price - b.price || a.id - b.id);
    },

    laptop(me, { id, date }) {
      const l = laptop(id);
      if (!l || l.deleted || user(l.ownerId).suspended) fail('This laptop is no longer listed.', 404);
      return { ...showLaptop(l, me), photos: l.photos, free: freeHours(l, checkDate(date)) };
    },

    request(me, { laptopId, date, start, hours }) {
      need(me);
      const l = laptop(laptopId);
      if (!l || l.deleted || user(l.ownerId).suspended) fail('This laptop is no longer listed.', 404);
      if (l.ownerId === me.id) fail('This is your own laptop.');
      checkDate(date);
      checkSpan(start, hours);
      const free = freeHours(l, date);
      for (let h = start; h < start + hours; h++)
        if (!free.includes(h)) fail(`${hourText(h)} was just taken. Pick other hours.`, 409);
      const b = store.add('bookings', {
        laptopId, renterId: me.id, date, start, hours, price: l.price, deposit: RULES.deposit,
        status: 'waiting', createdAt: now(),
      });
      return showBooking(b);
    },

    myRentals(me) {
      need(me);
      const order = (b) => at(b.date, b.start);
      const mine = bookings().filter((b) => b.renterId === me.id);
      const open = (b) => ['waiting', 'approved', 'paid', 'inuse'].includes(stateOf(b));
      return [
        ...mine.filter(open).sort((a, b) => order(a) - order(b)),
        ...mine.filter((b) => !open(b)).sort((a, b) => order(b) - order(a)),
      ].map(showBooking);
    },

    rental: (me, { id }) => showBooking(
      store.get('bookings', id)?.renterId === need(me).id ? store.get('bookings', id) : fail('That rental was not found.', 404)),

    // ASSUMPTION: cancelling before pickup is free and a paid rental is fully
    // refunded. The project files do not decide this.
    cancel(me, { id }) {
      const b = myRental(me, id, 'waiting', 'approved', 'paid');
      save(b, { refunded: b.status === 'paid', status: 'cancelled' });
    },

    // TEST PAYMENT: no money moves. A real PromptPay provider goes here, and
    // must confirm the amount before the status changes.
    pay(me, { id }) {
      save(myRental(me, id, 'approved'), { status: 'paid', paidAt: now() });
    },

    pickUp(me, { id, photo: p }) {
      const b = myRental(me, id, 'paid');
      if (!showBooking(b).canPickUp) fail(`You can pick it up from ${RULES.pickupEarlyMinutes} minutes before the start.`);
      save(b, { status: 'inuse', pickupPhoto: photo(p, 'the laptop at pickup'), pickedUpAt: now() });
    },

    giveBack(me, { id, photo: p }) {
      save(myRental(me, id, 'inuse'), { status: 'returned', returnPhoto: photo(p, 'the laptop at return'), returnedAt: now() });
    },

    // ---- Laptop owner --------------------------------------------------
    lending(me) {
      need(me);
      const mine = laptops().filter((l) => l.ownerId === me.id);
      const all = bookings().filter((b) => laptop(b.laptopId).ownerId === me.id);
      const month = today(now()).slice(0, 7);
      const done = all.filter((b) => b.status === 'done' && today(b.doneAt).slice(0, 7) === month);
      const pick = (...states) => all
        .filter((b) => states.includes(stateOf(b)))
        .sort((a, b) => at(a.date, a.start) - at(b.date, b.start))
        .map((b) => ({ ...showBooking(b), renter: user(b.renterId).name, youGet: split(b.price * b.hours).owner }));
      return {
        earned: done.reduce((sum, b) => sum + split(b.price * b.hours).owner, 0),
        rentals: done.length,
        requests: pick('waiting'),
        returns: pick('returned').map((b) => {
          const full = store.get('bookings', b.id);
          return { ...b, pickupPhoto: full.pickupPhoto, returnPhoto: full.returnPhoto };
        }),
        upcoming: pick('approved', 'paid', 'inuse'),
        problems: pick('problem'),
        listings: mine.map((l) => showLaptop(l, me)),
      };
    },

    approve: (me, { id }) => { save(myLending(me, id, 'waiting'), { status: 'approved' }); },
    reject: (me, { id }) => { save(myLending(me, id, 'waiting'), { status: 'rejected' }); },
    allGood: (me, { id }) => {
      save(myLending(me, id, 'returned'), { status: 'done', depositTo: 'renter', doneAt: now() });
    },
    reportProblem(me, { id, problem }) {
      save(myLending(me, id, 'returned'), { status: 'problem', problem: text(problem, 'What is wrong', 500) });
    },

    myLaptop: (me, { id }) => ({ ...showLaptop(myLaptop(me, id), me), photos: laptop(id).photos }),

    saveLaptop(me, f) {
      need(me);
      const days = Array.isArray(f.days) ? [...new Set(f.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
      if (!days.length) fail('Press at least one day.');
      if (!Number.isInteger(f.from) || !Number.isInteger(f.until) || f.from < RULES.openHour || f.until > RULES.closeHour || f.from >= f.until)
        fail('"Until" must be later than "From".');
      const photos = {};
      for (const side of ['front', 'keyboard', 'defects']) if (f.photos?.[side]) photos[side] = photo(f.photos[side], side);
      const data = {
        model: text(f.model, 'The laptop name', 40),
        cpu: text(f.cpu, 'The processor', 30, false),
        memory: oneOf(f.memory, RULES.memory, 'memory size'),
        system: oneOf(f.system, RULES.systems, 'system'),
        screen: oneOf(f.screen, RULES.screens, 'screen size'),
        storage: oneOf(f.storage, RULES.storage, 'storage size'),
        gpu: f.gpu === true, charger: f.charger === true,
        days, from: f.from, until: f.until,
        place: oneOf(f.place, RULES.places, 'place'),
        notes: text(f.notes, 'The note', 300, false),
        photos,
      };
      if (f.id) store.put('laptops', { ...myLaptop(me, f.id), ...data });
      else store.add('laptops', { ...data, ownerId: me.id, price: RULES.pricePerHour, createdAt: now() });
    },

    deleteLaptop(me, { id }) {
      const l = myLaptop(me, id);
      if (bookings().some((b) => b.laptopId === id && ['waiting', 'approved', 'paid', 'inuse', 'returned', 'problem', 'missed'].includes(stateOf(b))))
        fail('This laptop has open rentals. Finish or reject them first.', 409);
      store.put('laptops', { ...l, deleted: true });
    },

    // ---- Admin (in the use case diagram, not drawn in the wireframe) ----
    admin(me) {
      needAdmin(me);
      const done = bookings().filter((b) => b.status === 'done');
      const owed = {};
      for (const b of done) if (!b.paidOut) {
        const id = laptop(b.laptopId).ownerId;
        owed[id] = (owed[id] || 0) + split(b.price * b.hours).owner + (b.depositTo === 'owner' ? b.deposit : 0);
      }
      const months = {};
      for (const b of done) {
        const m = (months[today(b.doneAt).slice(0, 7)] ??= { rentals: 0, rent: 0, fee: 0 });
        const s = split(b.price * b.hours);
        m.rentals++; m.rent += s.rent; m.fee += s.fee;
      }
      return {
        users: users().map((u) => ({
          id: u.id, name: u.name, email: u.email, confirmed: u.confirmed, suspended: u.suspended, admin: u.admin,
          laptops: laptops().filter((l) => l.ownerId === u.id).length,
          rentals: bookings().filter((b) => b.renterId === u.id).length,
        })),
        problems: bookings().filter((b) => ['problem', 'missed'].includes(stateOf(b))).map((b) => ({
          ...showBooking(b), problem: b.problem || 'Paid, but never picked up.', renter: user(b.renterId).name,
          owner: user(laptop(b.laptopId).ownerId).name, pickupPhoto: b.pickupPhoto, returnPhoto: b.returnPhoto,
        })),
        payouts: Object.entries(owed).map(([id, amount]) => ({ id: +id, name: user(+id).name, amount })),
        months: Object.entries(months).sort().reverse().slice(0, 6).map(([month, m]) => ({ month, ...m })),
      };
    },

    suspend(me, { id, suspended }) {
      needAdmin(me);
      const u = user(id) || fail('That person was not found.', 404);
      if (u.admin) fail('An admin cannot be suspended.');
      store.put('users', { ...u, suspended: suspended === true });
    },

    // ASSUMPTION: after a problem the admin gives the whole deposit to one side.
    settle(me, { id, depositTo }) {
      needAdmin(me);
      const b = store.get('bookings', id);
      if (!b || !['problem', 'missed'].includes(stateOf(b))) fail('This case is already closed.', 409);
      save(b, { status: 'done', depositTo: oneOf(depositTo, ['renter', 'owner'], 'side'), doneAt: now() });
    },

    // Records a transfer the admin made at the bank. It does not move money.
    markPaidOut(me, { ownerId, amount }) {
      needAdmin(me);
      const due = actions.admin(me).payouts.find((p) => p.id === ownerId);
      if (!due || due.amount !== amount) fail('The amount has changed. Check it again.', 409);
      for (const b of bookings())
        if (b.status === 'done' && !b.paidOut && laptop(b.laptopId).ownerId === ownerId) save(b, { paidOut: now() });
    },
  };

  return {
    user,
    async run(name, userId, args) {
      if (!Object.hasOwn(actions, name)) fail('Unknown request.', 404);
      const u = userId && user(userId);
      const me = u && !u.suspended ? u : null;
      return (await actions[name](me, args && typeof args === 'object' ? args : {})) ?? null;
    },
  };
}
