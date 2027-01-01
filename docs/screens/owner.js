import { api } from '../api.js';
import { RULES, DAY_NAMES, daysText, hourText, split } from '../rules.js';
import { drawLaptop, laptopIconFor } from '../art.js';
import { html, strip, allHours, money, baht, ask, toast, selectField, addPhoto, shrinkPhoto } from '../ui.js';
import { tag, when } from './renter.js';

const ticked = {}; // return checklist, kept while the page refreshes
const CHECKS = ['Screen', 'Keyboard', 'Body', 'Charger'];

// ---- Owner 1: My laptops -----------------------------------------------
export async function lending(app) {
  const d = await api('lending');
  const act = async (name, args, message) => { await api(name, args); toast(message); await app.reload(); };
  const list = (title, rows) => rows.length ? html`<h2>${title}</h2><div class="list">${rows.map((b) => html`<article class="item">${laptopIconFor(b)}<div class="grow"><h3 class="name">${b.title}</h3><p class="muted small">${when(b)}, ${b.place}, rented by ${b.renter}</p></div>${tag(b)}</article>`)}</div>` : '';
  return {
    live: true,
    view: () => html`<div class="stack wide">
      <div class="row between"><div class="stack tight"><h1>You earned ${baht(d.earned)} from ${d.rentals} rental${d.rentals === 1 ? '' : 's'} this month</h1><p class="muted">Paid to your bank account at the end of the month, after the 20% platform fee.</p></div><a class="key ${d.listings.length ? '' : 'go'}" href="#list">List a laptop</a></div>
      ${d.requests.length + d.returns.length ? html`<div class="halves">
        ${d.requests.map((b) => html`<section class="card stack"><h2>Someone wants your ${b.model}</h2><p>${when(b)}. You receive ${baht(b.youGet)}.</p>${strip(allHours, b.start, b.hours)}
          <p class="muted small">Asked by ${b.renter}</p><div class="row"><button class="key go" id="yes-${b.id}" data-do="approve" data-id="${b.id}">Approve</button><button class="key danger" id="no-${b.id}" data-do="reject" data-id="${b.id}">Reject</button></div></section>`)}
        ${d.returns.map((b) => html`<section class="card stack"><h2>Your ${b.model} is back</h2><p>Look it over before the deposit is returned to ${b.renter}.</p>
          ${proof(b)}
          <div class="row" role="group" aria-label="Return checklist">${CHECKS.map((c) => html`<label class="check"><input type="checkbox" id="check-${b.id}-${c}" data-change="tick" data-id="${b.id}" value="${c}" ${ticked[b.id]?.has(c) ? html`checked` : ''}>${c}</label>`)}</div>
          <div class="row"><button class="key go" id="good-${b.id}" data-do="allGood" data-id="${b.id}">All good</button><button class="key danger" id="bad-${b.id}" data-do="problem" data-id="${b.id}">Report a problem</button></div></section>`)}</div>` : ''}
      ${list('Booked and in use', d.upcoming)}${list('Problems the admin is handling', d.problems)}
      <h2>My listings</h2>
      ${d.listings.length ? html`<div class="list">${d.listings.map((l) => html`<article class="item">${laptopIconFor(l)}<div class="grow"><h3 class="name">${l.title}</h3><p class="muted small">${daysText(l.days)}, ${hourText(l.from)} to ${hourText(l.until)}, ${l.price} THB per hour</p></div>
        <span class="tag approved">Open for rent</span><div class="row"><a class="key" href="#edit-${l.id}" aria-label="Edit ${l.title}">Edit</a><button class="key danger" id="delete-${l.id}" data-do="remove" data-id="${l.id}" aria-label="Delete ${l.title}">Delete</button></div></article>`)}</div>`
        : html`<div class="card empty"><p>You have no laptop listed. A 4-hour rental earns you ${baht(split(4 * RULES.pricePerHour).owner)}.</p></div>`}</div>`,
    change: { tick(el) { const set = (ticked[el.dataset.id] ??= new Set()); el.checked ? set.add(el.value) : set.delete(el.value); } },
    do: {
      approve: (el) => act('approve', { id: +el.dataset.id }, 'Approved. The renter pays next.'),
      reject(el) {
        ask({ title: 'Reject this request?', body: html`<p>The renter is told and can pick another laptop.</p>`, button: 'Yes, reject', danger: true, submit: () => act('reject', { id: +el.dataset.id }, 'Rejected.') });
      },
      allGood(el) {
        const left = CHECKS.filter((c) => !ticked[el.dataset.id]?.has(c));
        if (left.length) throw new Error(`Tick what you checked first: ${left.join(', ').toLowerCase()}.`);
        return act('allGood', { id: +el.dataset.id }, 'Done. The deposit goes back to the renter.');
      },
      problem(el) {
        ask({
          title: 'Report a problem', button: 'Send to admin', danger: true,
          body: html`<p>The deposit is held until the admin decides.</p><label class="field">What is wrong?<textarea name="problem" maxlength="500" required></textarea></label>`,
          submit: (form) => act('reportProblem', { id: +el.dataset.id, problem: form.problem.value }, 'Sent. The admin will look at it.'),
        });
      },
      remove(el) {
        const l = d.listings.find((x) => x.id === +el.dataset.id);
        ask({ title: `Delete ${l.title}?`, body: html`<p>Renters will not see it any more. This cannot be undone.</p>`, button: 'Yes, delete', danger: true, submit: () => act('deleteLaptop', { id: l.id }, 'Listing deleted.') });
      },
    },
  };
}
export const proof = (b) => b.pickupPhoto || b.returnPhoto ? html`<div class="proof">${[['At pickup', b.pickupPhoto], ['At return', b.returnPhoto]].filter(([, src]) => src).map(([t, src]) => html`<figure><img src="${src}" alt="${t}">${t}</figure>`)}</div>` : '';

// ---- Owner 2: List a laptop (also used to edit one) --------------------
export async function listing(app, arg) {
  const id = arg ? +arg : null;
  const f = id ? await api('myLaptop', { id }) : {
    model: '', cpu: '', memory: '8 GB', system: 'Windows 11', screen: '14 inch', storage: '512 GB', gpu: false, charger: true,
    days: [1, 2, 3, 4, 5], from: RULES.openHour, until: RULES.closeHour, place: RULES.places[0], notes: '', photos: {},
  };
  const form = () => document.querySelector('[data-form=listing]');
  const readForm = () => {
    const el = form().elements;
    for (const k of ['model', 'cpu', 'memory', 'system', 'screen', 'storage', 'place', 'notes']) f[k] = el[k].value;
    f.from = +el.from.value; f.until = +el.until.value; f.gpu = el.gpu.value === 'yes'; f.charger = el.charger.checked;
  };
  const four = split(4 * RULES.pricePerHour);
  const preview = () => html`<h2 class="muted">Renters will see this</h2>
    <div class="card stack"><div class="picture photo-big">${f.photos.front ? html`<img src="${f.photos.front}" alt="">` : drawLaptop(f)}</div><h2>${f.model.trim() || 'Your laptop'}, ${f.memory} RAM</h2><p>${f.days.length ? daysText(f.days) : 'No days yet'}, ${hourText(f.from)} to ${hourText(f.until)}<br>${f.place}</p></div>
    ${money([['4-hour rental', four.rent], ['Platform fee 20%', -four.fee], ['You receive', four.owner, true]])}`;
  const show = () => { document.getElementById('preview').innerHTML = preview(); };
  const hours = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, hourText(from + i)]);
  return {
    view: () => html`<form class="two list-two" data-form="listing"><section class="stack">
        <h1>${id ? 'Edit your laptop' : 'Tell renters about your laptop'}</h1>
        <div class="three fields"><label class="field">Laptop<input name="model" id="model" required maxlength="40" placeholder="e.g. i5 laptop" value="${f.model}"></label><label class="field">Processor<input name="cpu" id="cpu" maxlength="30" placeholder="e.g. Intel Core i5" value="${f.cpu}"></label>
          ${selectField('memory', 'Memory', RULES.memory.map((m) => [m, m + ' RAM']), f.memory)}${selectField('system', 'System', RULES.systems, f.system)}
          ${selectField('screen', 'Screen', RULES.screens, f.screen)}${selectField('storage', 'Storage', RULES.storage, f.storage)}${selectField('gpu', 'Graphics', [['no', 'Built in'], ['yes', 'Dedicated GPU']], f.gpu ? 'yes' : 'no')}</div>
        <fieldset><legend>Press the days it is free</legend><div class="days">${[1, 2, 3, 4, 5, 6, 0].map((d) => html`<button type="button" class="hour" id="day-${d}" data-do="day" data-id="${d}" aria-pressed="${f.days.includes(d)}">${DAY_NAMES[d]}</button>`)}</div></fieldset>
        <div class="three fields">${selectField('from', 'From', hours(RULES.openHour, RULES.closeHour - 1), f.from)}${selectField('until', 'Until', hours(RULES.openHour + 1, RULES.closeHour), f.until)}${selectField('place', 'Pick-up and return point', RULES.places, f.place)}</div>
        <label class="field">Anything to know?<input name="notes" id="notes" maxlength="300" placeholder="e.g. scratch on the lid" value="${f.notes}"></label>
        <label class="check"><input type="checkbox" name="charger" id="charger" ${f.charger ? html`checked` : ''}>Charger included</label>
        <fieldset><legend>Add 3 photos</legend><div class="three" id="photos">${photos()}</div></fieldset></section>
      <section class="stack"><div class="stack" id="preview" aria-live="off">${preview()}</div><p class="error" role="alert"></p><button class="key go full" id="publish">${id ? 'Save changes' : 'Publish listing'}</button><a class="key full" href="#lending">Back</a></section></form>`,
    input() { readForm(); show(); },
    do: {
      day(el) {
        const d = +el.dataset.id;
        f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d];
        el.setAttribute('aria-pressed', f.days.includes(d));
        show();
      },
      async photo(el) {
        if (!el.files[0]) return;
        f.photos[el.dataset.photo] = await shrinkPhoto(el.files[0]);
        document.getElementById('photos').innerHTML = html`${photos()}`;
        show();
      },
    },
    submit: {
      async listing() { readForm(); await api('saveLaptop', { ...f, id }); toast(id ? 'Changes saved.' : 'Published. Renters can find it now.'); app.go('lending'); },
    },
  };
  function photos() { return [['front', 'Front'], ['keyboard', 'Keyboard'], ['defects', 'Any defects']].map(([s, t]) => addPhoto(s, t, f.photos[s])); }
}
