// Not drawn in the wireframe. It covers the admin's four jobs in the use case
// diagram: check and suspend users, damaged laptops, transfers and reports.
import { api } from '../api.js';
import { monthText } from '../rules.js';
import { html, baht, ask, toast } from '../ui.js';
import { when } from './renter.js';
import { proof } from './owner.js';

export async function admin(app) {
  const d = await api('admin');
  const act = async (name, args, message) => { await api(name, args); toast(message); await app.reload(); };
  return {
    view: () => html`<div class="stack wide"><h1>Admin</h1>
      <h2>Laptop problems</h2>
      ${d.problems.length ? html`<div class="halves">${d.problems.map((b) => html`<section class="card stack"><h3 class="name">${b.title}</h3><p>${b.problem}</p><p class="muted small">${when(b)}. Renter: ${b.renter}. Owner: ${b.owner}. Deposit: ${baht(b.deposit)}.</p>${proof(b)}
        <div class="row"><button class="key" id="to-renter-${b.id}" data-do="settle" data-id="${b.id}" data-to="renter">Deposit to renter</button><button class="key" id="to-owner-${b.id}" data-do="settle" data-id="${b.id}" data-to="owner">Deposit to owner</button></div></section>`)}</div>` : html`<div class="card empty"><p>No open problems.</p></div>`}
      <h2>Money to transfer to owners</h2>
      ${d.payouts.length ? html`<div class="list">${d.payouts.map((p) => html`<article class="item"><h3 class="name grow">${p.name}</h3><span class="price">${baht(p.amount)}</span><button class="key" id="paid-${p.id}" data-do="paidOut" data-id="${p.id}">Mark as transferred</button></article>`)}</div>` : html`<div class="card empty"><p>Every owner is paid.</p></div>`}
      <h2>Rental report</h2>
      ${d.months.length ? html`<div class="list scroll"><table><thead><tr><th>Month</th><th class="num">Rentals</th><th class="num">Renters paid</th><th class="num">Platform fee</th></tr></thead><tbody>${d.months.map((m) => html`<tr><td>${monthText(m.month)}</td><td class="num">${m.rentals}</td><td class="num">${baht(m.rent)}</td><td class="num">${baht(m.fee)}</td></tr>`)}</tbody></table></div>` : html`<div class="card empty"><p>No finished rentals yet.</p></div>`}
      <h2>Users</h2>
      <div class="list">${d.users.map((u) => html`<article class="item"><div class="grow"><h3 class="name">${u.name}</h3><p class="muted small">${u.email}. Laptops: ${u.laptops}. Rentals: ${u.rentals}.</p></div>
        ${u.admin ? html`<span class="tag inuse">Admin</span>` : html`<span class="tag ${u.suspended ? 'rejected' : u.confirmed ? 'approved' : 'waiting'}">${u.suspended ? 'Suspended' : u.confirmed ? 'Active' : 'Email not confirmed'}</span><button class="key ${u.suspended ? '' : 'danger'}" id="user-${u.id}" data-do="suspend" data-id="${u.id}">${u.suspended ? 'Let back in' : 'Suspend'}</button>`}</article>`)}</div></div>`,
    do: {
      settle(el) {
        const to = el.dataset.to;
        ask({ title: `Give the deposit to the ${to}?`, body: html`<p>This closes the case.</p>`, button: 'Yes, close the case', submit: () => act('settle', { id: +el.dataset.id, depositTo: to }, 'Case closed.') });
      },
      paidOut(el) {
        const p = d.payouts.find((x) => x.id === +el.dataset.id);
        ask({ title: `Did you transfer ${baht(p.amount)} to ${p.name}?`, body: html`<p>This only records it. Make the transfer at your bank first.</p>`, button: 'Yes, transferred', submit: () => act('markPaidOut', { ownerId: p.id, amount: p.amount }, 'Recorded.') });
      },
      suspend(el) {
        const u = d.users.find((x) => x.id === +el.dataset.id);
        const send = () => act('suspend', { id: u.id, suspended: !u.suspended }, u.suspended ? `${u.name} is back.` : `${u.name} is suspended.`);
        if (u.suspended) return send();
        ask({ title: `Suspend ${u.name}?`, body: html`<p>They cannot log in, and their laptops are hidden.</p>`, button: 'Yes, suspend', danger: true, submit: send });
      },
    },
  };
}
