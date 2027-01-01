import { api } from '../api.js';
import { RULES, today, addDays, weekday, dayText, daysText, hourText, hoursText, spanText } from '../rules.js';
import { drawLaptop, laptopIconFor } from '../art.js';
import { html, choice, strip, allHours, money, baht, ask, askPhoto, toast } from '../ui.js';

const firstDay = () => today(Date.now());
const dayOptions = () => Array.from({ length: RULES.daysAhead + 1 }, (_, i) => addDays(firstDay(), i)).map((d) => [d, dayText(d)]);
const nextStudyDay = () => { let d = addDays(firstDay(), 1); while (weekday(d) % 6 === 0) d = addDays(d, 1); return d; };

// Kept while the visitor moves between pages.
const want = { date: nextStudyDay(), start: 13, hours: 4, place: RULES.places[0] };
const filters = { system: '', bigMemory: false, gpu: false };
let picked = null; // { laptopId, date, start, hours }

// ---- Renter 1: Find a laptop -------------------------------------------
export async function find(app) {
  if (want.date < firstDay()) want.date = nextStudyDay();
  let shown = { ...want };
  let results = await api('search', { ...shown, ...filters });
  const search = async () => { const asked = { ...want }; results = await api('search', { ...asked, ...filters }); shown = asked; app.draw(); };
  const set = (key, number) => (el) => {
    want[key] = number ? +el.value : el.value;
    want.hours = Math.min(want.hours, RULES.closeHour - want.start);
    app.draw();
  };
  const chip = (id, label, on) => html`<button class="chip" id="chip-${id}" data-do="filter" data-id="${id}" aria-pressed="${on}">${label}</button>`;
  return {
    view: () => html`<div class="stack wide">
      <h1 class="sentence"><span>I need a laptop on</span>${choice('date', 'Day', dayOptions(), want.date)}
        <span>at</span>${choice('start', 'Start time', allHours.map((h) => [h, hourText(h)]), want.start)}
        <span>for</span>${choice('hours', 'How long', allHours.filter((h) => want.start + h - RULES.openHour + 1 <= RULES.closeHour).map((h) => [h - RULES.openHour + 1, hoursText(h - RULES.openHour + 1)]), want.hours)}
        <span>near</span>${choice('place', 'Place', RULES.places.map((p) => [p, p]), want.place)}
        <button class="key go" id="show" data-do="search">Show laptops</button></h1>
      <div class="row" role="group" aria-label="Filters">
        ${chip('any', 'Any laptop', !filters.system && !filters.bigMemory && !filters.gpu)}
        ${chip('Windows', 'Windows', filters.system === 'Windows')}${chip('macOS', 'macOS', filters.system === 'macOS')}
        ${chip('bigMemory', '16 GB RAM or more', filters.bigMemory)}${chip('gpu', 'Dedicated GPU', filters.gpu)}</div>
      <section class="results" aria-live="polite">
        <div class="list-head"><h2>${results.length} laptop${results.length === 1 ? '' : 's'} free ${dayText(shown.date)} from ${spanText(shown.start, shown.hours)}, nearest first</h2>
          ${results.length ? html`<div class="strip" aria-hidden="true">${allHours.map((h) => html`<span>${h}</span>`)}</div><span class="legend">Yellow keys = your hours</span>` : ''}</div>
        ${results.map((l) => html`<article class="result">
          ${l.photo ? html`<span class="thumb"><img src="${l.photo}" alt=""></span>` : laptopIconFor(l)}
          <div><h3 class="name">${l.title}</h3><p class="muted small">${l.cpu ? l.cpu + ', ' : ''}${l.screen}, ${l.gpu ? 'dedicated GPU' : l.system}${l.mine ? '. Your laptop' : ''}</p></div>
          <p class="where">${l.place}</p>${strip(l.free, shown.start, shown.hours)}
          <span class="price">${l.price} THB/hr</span>
          <button class="key" id="view-${l.id}" data-do="view" data-id="${l.id}" aria-label="View ${l.title}, ${l.place}">View</button></article>`)}
        ${results.length ? '' : html`<div class="empty"><p>No laptop is free for all of these hours. Try fewer hours, another day or fewer filters.</p></div>`}
      </section></div>`,
    change: { date: set('date'), start: set('start', true), hours: set('hours', true), place: set('place') },
    do: {
      search,
      filter(el) {
        const id = el.dataset.id;
        if (id === 'any') Object.assign(filters, { system: '', bigMemory: false, gpu: false });
        else if (id === 'bigMemory' || id === 'gpu') filters[id] = !filters[id];
        else filters.system = filters.system === id ? '' : id;
        return search();
      },
      view(el) { picked = { ...shown, laptopId: +el.dataset.id }; app.go('laptop-' + el.dataset.id); },
    },
  };
}

// ---- Renter 2: Details and booking -------------------------------------
export async function details(app, arg) {
  const id = +arg;
  if (picked?.laptopId !== id) picked = { laptopId: id, date: want.date, start: null, hours: 0 };
  const p = picked;
  let l = await api('laptop', { id, date: p.date });
  let side = 'front';
  const keep = () => { // drop chosen hours that are not free any more
    for (let h = p.start; h < p.start + p.hours; h++) if (!l.free.includes(h)) { p.start = null; p.hours = 0; }
  };
  keep();
  const spec = (big, small) => html`<div><b>${big}</b><span class="muted small">${small}</span></div>`;
  return {
    view: () => html`<div class="two">
      <section class="stack">
        <div class="picture photo-big">${l.photos[side] ? html`<img src="${l.photos[side]}" alt="${l.title}, ${side}">` : html`${drawLaptop(l, side)}<span class="tag">${side === 'defects' ? `No photo of damage yet. ${l.notes ? `Owner's note: ${l.notes}` : 'The owner left no note.'}` : 'Drawing of this model. The owner has not added a photo.'}</span>`}</div>
        <div class="three">${[['front', 'Front'], ['keyboard', 'Keyboard'], ['defects', 'Defects']].map(([s, t]) => html`<button class="picture side" id="side-${s}" data-do="side" data-id="${s}" aria-pressed="${side === s}">${l.photos[s] ? html`<img src="${l.photos[s]}" alt="">` : drawLaptop(l, s)}<span>${t}</span></button>`)}</div>
        <h1>${l.title}</h1>
        <div class="specs">${l.cpu ? spec(l.cpu, 'processor') : ''}${spec(l.memory, 'memory')}${spec(l.storage, 'storage')}${spec(l.screen, 'screen')}${spec(l.system, 'system')}${spec(l.gpu ? 'Dedicated' : 'Built in', 'graphics')}${spec(l.charger ? 'Charger' : 'No charger', l.charger ? 'included' : 'bring your own')}${spec(daysText(l.days), `${hourText(l.from)} to ${hourText(l.until)}`)}</div>
        <p>Pick up and return at ${l.place}. The owner signed up with a university email.</p>
        ${l.notes ? html`<p class="muted">Owner's note: ${l.notes}</p>` : ''}
      </section>
      <section class="card stack" aria-label="Booking">
        <div class="row between"><h2>Press the hours you need</h2>${choice('day', 'Day', dayOptions(), p.date, 'date')}</div>
        <div class="keypad">${allHours.map((h) => {
          const mine = p.hours && h >= p.start && h < p.start + p.hours;
          const free = l.free.includes(h);
          return html`<button class="hour" id="hour-${h}" data-do="hour" data-id="${h}" aria-pressed="${!!mine}" ${free ? '' : html`disabled`}>${hourText(h)}<small>${mine ? 'yours' : free ? 'free' : 'booked'}</small></button>`;
        })}</div>
        <p aria-live="polite"><b>${p.hours ? `${spanText(p.start, p.hours)}, ${hoursText(p.hours)}` : l.free.length ? 'No hours chosen yet' : 'Nothing is free this day. Pick another day.'}</b></p>
        ${p.hours ? money([[`${hoursText(p.hours)} × ${l.price} THB`, p.hours * l.price], ['Deposit, back when returned intact', RULES.deposit], ['Total', p.hours * l.price + RULES.deposit, true]]) : ''}
        <button class="key go full" id="request" data-do="request" ${p.hours && !l.mine ? '' : html`disabled`}>${l.mine ? 'This is your laptop' : 'Request rental'}</button>
        <p class="muted small">You pay after the owner approves.</p>
      </section></div>`,
    change: { async day(el) { p.date = el.value; l = await api('laptop', { id, date: p.date }); keep(); app.draw(); } },
    do: {
      side(el) { side = el.dataset.id; app.draw(); },
      hour(el) {
        const h = +el.dataset.id;
        const end = p.start + p.hours;
        if (!p.hours) Object.assign(p, { start: h, hours: 1 });
        else if (h === end) p.hours++;
        else if (h === p.start - 1) Object.assign(p, { start: h, hours: p.hours + 1 });
        else if (h === p.start) Object.assign(p, { start: p.start + 1, hours: p.hours - 1 });
        else if (h > p.start && h < end) p.hours = h - p.start; // let go of this hour and the later ones
        else Object.assign(p, { start: h, hours: 1 });
        app.draw();
      },
      async request() {
        if (!app.me) { app.after = 'laptop-' + id; toast('Log in first. Your hours are kept.'); return app.go('account'); }
        await api('request', p);
        picked = null;
        toast('Request sent. The owner answers next.');
        app.go('rentals');
      },
    },
  };
}

// ---- Renter 3: My rentals ----------------------------------------------
const STATUS = {
  waiting: ['waiting', 'Waiting for owner'], approved: ['approved', 'Approved, pay to confirm'], paid: ['approved', 'Paid, ready to pick up'],
  inuse: ['inuse', 'In use'], returned: ['returned', 'Returned, owner is checking'], rejected: ['rejected', 'Rejected'],
  cancelled: ['', 'Cancelled'], expired: ['', 'Out of time'], missed: ['rejected', 'Not picked up, admin will decide'], problem: ['rejected', 'Problem reported, admin will decide'],
};
export const tag = (b) => {
  const [look, words] = b.state === 'done' ? ['returned', b.depositTo === 'renter' ? 'Returned, deposit sent back' : 'Closed, deposit went to the owner'] : STATUS[b.state];
  return html`<span class="tag ${look}">${words}${b.refunded ? ', refunded' : ''}</span>`;
};
export const when = (b) => `${dayText(b.date)}, ${spanText(b.start, b.hours)}`;

function timeLeft(b) {
  const minutes = Math.ceil((b.endsAt - Date.now()) / 60e3);
  const words = (m) => [m >= 60 ? hoursText(Math.floor(m / 60)) : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ');
  return minutes > 0 ? { cells: Math.min(b.hours, Math.ceil(minutes / 60)), words: `${words(minutes)} left` } : { cells: 0, words: `${words(Math.max(1, -minutes))} late` };
}

export async function rentals(app) {
  const all = await api('myRentals');
  const find = (el) => all.find((b) => b.id === +el.dataset.id);
  const others = all.filter((b) => b.state !== 'inuse');
  const act = async (name, args, message) => { await api(name, args); toast(message); await app.reload(); };
  return {
    live: true,
    view: () => html`<div class="stack wide"><h1>My rentals</h1>
      ${all.filter((b) => b.state === 'inuse').map((b) => {
        const t = timeLeft(b);
        return html`<section class="card current"><div class="battery ${b.hours > 4 ? 'many' : ''}" aria-hidden="true"><div>${Array.from({ length: b.hours }, (_, i) => html`<i class="${i < t.cells ? (t.cells === 1 ? 'last' : 'left') : ''}"></i>`)}</div></div>
          <div><p class="big">${t.words}</p><p>${b.title}. Return to ${b.place} by ${hourText(b.start + b.hours)}.</p></div>
          <button class="key go" id="return-${b.id}" data-do="giveBack" data-id="${b.id}">Report return</button></section>`;
      })}
      <h2>Coming up and past</h2>
      ${others.length ? html`<div class="list">${others.map((b) => html`<article class="item">${laptopIconFor(b)}
        <div class="grow"><h3 class="name">${b.title}</h3><p class="muted small">${when(b)}, ${b.place}</p></div>${tag(b)}
        ${['waiting', 'approved', 'paid'].includes(b.state) ? html`<div class="row"><button class="key" id="cancel-${b.id}" data-do="cancel" data-id="${b.id}">${b.state === 'waiting' ? 'Cancel request' : 'Cancel'}</button>
          ${b.state === 'approved' ? html`<a class="key go" href="#pay-${b.id}">Pay ${baht(b.total)}</a>` : ''}
          ${b.canPickUp ? html`<button class="key go" id="pick-${b.id}" data-do="pickUp" data-id="${b.id}">Pick up</button>` : ''}</div>` : ''}</article>`)}</div>`
        : html`<div class="card empty"><p>No rentals here yet.</p><a class="key go" href="#find">Find a laptop</a></div>`}</div>`,
    do: {
      cancel(el) {
        const b = find(el);
        ask({
          title: b.state === 'waiting' ? 'Cancel this request?' : 'Cancel this rental?', button: 'Yes, cancel', danger: true,
          body: html`<p>${b.title}, ${when(b)}.${b.state === 'paid' ? ` You get the full ${baht(b.total)} back.` : ' You have not paid anything.'}</p>`,
          submit: () => act('cancel', { id: b.id }, 'Cancelled.'),
        });
      },
      pickUp(el) {
        const b = find(el);
        askPhoto({ title: 'Pick up the laptop', text: 'Take a photo of the laptop with the owner. It shows how it looked at the start.', button: 'Start rental', submit: (photo) => act('pickUp', { id: b.id, photo }, 'Your rental has started.') });
      },
      giveBack(el) {
        const b = find(el);
        askPhoto({ title: 'Return the laptop', text: `Hand it back at ${b.place} and take a photo. The owner checks it, then your deposit is returned.`, button: 'Report return', submit: (photo) => act('giveBack', { id: b.id, photo }, 'Return reported. The owner checks the laptop next.') });
      },
    },
  };
}

// ---- Renter 4: Payment -------------------------------------------------
export async function pay(app, arg) {
  const b = await api('rental', { id: +arg });
  if (b.state !== 'approved') return { view: () => html`<div class="card empty"><h1>Nothing to pay here</h1><p>This rental is: ${tag(b)}</p><a class="key" href="#rentals">My rentals</a></div>` };
  return {
    view: () => html`<div class="two pay"><section class="stack">
        <h1 class="big">Scan, pay, done</h1>
        <p>A PromptPay code will show here. Payments are not connected yet, so this is a test payment.</p>
        <div class="row wide"><div class="code"><b>PromptPay code</b><span class="small">Sample only. Nothing to scan and no money moves.</span></div><p class="big">${baht(b.total)}</p></div>
        <div class="row"><button class="key go" id="check" data-do="pay">Check my payment</button><a class="key" href="#rentals">Back</a></div></section>
      <section class="card stack"><h2>Your rental</h2><p>${b.title}<br>${when(b)}<br>${b.place}</p>
        ${money([[`${hoursText(b.hours)} × ${b.price} THB`, b.hours * b.price], ['Deposit', b.deposit], ['Total', b.total, true]])}
        <hr><p class="muted small">You get the ${baht(b.deposit)} deposit back when the laptop is returned intact.</p></section></div>`,
    do: { async pay() { await api('pay', { id: b.id }); toast('Test payment done. The laptop is yours for these hours.'); app.go('rentals'); } },
  };
}
