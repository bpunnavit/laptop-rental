// Small shared pieces: safe HTML, icons, the dialog and photos.
import { RULES } from './rules.js';

class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (v) => v instanceof Html ? v.s : Array.isArray(v) ? v.map(show).join('') : v === false || v == null ? '' : escape(v);
// html`...` escapes every value that is not html`...` itself.
export const html = (parts, ...values) => new Html(parts.reduce((out, p, i) => out + show(values[i - 1]) + p));

export const laptopIcon = html`<svg class="laptop-icon" viewBox="0 0 30 21" aria-hidden="true" stroke="#20242b" stroke-width="1.25"><rect x="5.42" y="1.25" width="19.17" height="13.33" rx="1.67" fill="#fff"/><path d="M1.67 18.75h26.66l-2.5-4.17H4.17z" fill="#dde2e8" stroke-linejoin="round"/><path d="M12.5 17.08h5" stroke-linecap="round"/></svg>`;
const chevron = html`<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3 6 5 5 5-5"/></svg>`;

// A word in a sentence that opens the normal menu of the device.
export const choice = (id, label, options, value, extra = '') => html`<span class="choice ${extra}"><span aria-hidden="true">${options.find(([v]) => v === value)?.[1]}</span>${chevron}<select id="${id}" data-change="${id}" aria-label="${label}">${options.map(([v, t]) => html`<option value="${v}" ${v === value ? html`selected` : ''}>${t}</option>`)}</select></span>`;

export const selectField = (id, label, list, value) => html`<label class="field">${label}<select id="${id}" name="${id}">${list.map((v) => { const [val, t] = Array.isArray(v) ? v : [v, v]; return html`<option value="${val}" ${val === value ? html`selected` : ''}>${t}</option>`; })}</select></label>`;

export const baht = (n) => `${n.toLocaleString('en-US')} THB`;
export const money = (rows) => html`<div class="money">${rows.map(([label, n, total]) => html`<div class="${total ? 'total' : ''}"><span>${label}</span><span>${n < 0 ? '−' : ''}${baht(Math.abs(n))}</span></div>`)}</div>`;

const allHours = Array.from({ length: RULES.closeHour - RULES.openHour }, (_, i) => RULES.openHour + i);
export { allHours };
export const strip = (free, start, hours) => html`<div class="strip" role="img" aria-label="Free hours: ${free.map((h) => h + ':00').join(', ') || 'none'}">${allHours.map((h) => html`<i class="${h >= start && h < start + hours ? 'yours' : free.includes(h) ? '' : 'booked'}"></i>`)}</div>`;

export const addPhoto = (id, label, src, extra = '') => html`<label class="add ${extra}"><span>+ ${label}</span>${src ? html`<img src="${src}" alt="Your photo: ${label}">` : ''}<input type="file" id="${id}" accept="image/*" data-photo="${id}" aria-label="Add photo: ${label}"></label>`;

// Photos are made small before they are saved.
export async function shrinkPhoto(file) {
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Error('This file is not a photo the browser can open. Try a JPG or PNG.'); }
  const scale = Math.min(1, 720 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}

const dialog = document.getElementById('dialog');
// Opens a question. `submit` gets the form; throw to show an error in place.
export function ask({ title, body, button, danger = false, submit }) {
  dialog.innerHTML = html`<form class="stack"><h2 id="dialog-title">${title}</h2>${body}<p class="error" role="alert"></p><div class="row"><button class="key ${danger ? 'danger' : 'go'}">${button}</button><button type="button" class="key" data-close>Back</button></div></form>`;
  const form = dialog.querySelector('form');
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const go = form.querySelector('button');
    go.disabled = true;
    try { await submit(form); dialog.close(); } catch (err) { form.querySelector('.error').textContent = err.message; go.disabled = false; }
  };
  dialog.showModal();
}
export function askPhoto({ title, text, button, submit }) {
  let src;
  const body = () => html`<p>${text}</p><div id="proof">${addPhoto('proof-photo', 'Take or choose a photo', src, 'tall')}</div>`;
  ask({ title, body: body(), button, submit: () => { if (!src) throw new Error('Add a photo first.'); return submit(src); } });
  dialog.querySelector('#proof').onchange = async (e) => {
    const error = dialog.querySelector('.error');
    try { src = await shrinkPhoto(e.target.files[0]); error.textContent = ''; dialog.querySelector('#proof').innerHTML = addPhoto('proof-photo', 'Take or choose a photo', src, 'tall'); } catch (err) { error.textContent = err.message; }
  };
}

const toastBox = document.getElementById('toast');
let timer;
export function toast(message) { toastBox.textContent = message; clearTimeout(timer); timer = setTimeout(() => { toastBox.textContent = ''; }, 5000); }
