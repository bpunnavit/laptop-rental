// Draws a laptop from its own details, for listings without photos.
// A Mac, a Ryzen laptop, a gaming laptop and so on each look different.
import { html } from './ui.js';

const INK = '#20242b';
const LOOKS = {
  mac: { body: '#dde2e8', deck: '#c3cad3', keys: INK, paper: '#ffd75e', hills: ['#f5633a', '#fad9d3'] },
  gpu: { body: '#343a44', deck: '#4a515d', keys: '#f5633a', paper: '#20242b', hills: ['#f5633a', '#59616c'] },
  ryzen: { body: '#59616c', deck: '#767f8b', keys: '#eff2f5', paper: '#bce5c4', hills: ['#7cc48b', '#ffd75e'] },
  linux: { body: '#59616c', deck: '#767f8b', keys: '#eff2f5', paper: '#fad9d3', hills: ['#f5633a', '#ffd75e'] },
  windows: { body: '#8d96a3', deck: '#aab2bd', keys: INK, paper: '#bfd9ff', hills: ['#7fb0ff', '#eff2f5'] },
};
const kindOf = (l) => l.system === 'macOS' ? 'mac' : l.gpu ? 'gpu' : /ryzen|amd/i.test(l.model + l.cpu) ? 'ryzen' : l.system === 'Linux' ? 'linux' : 'windows';
const inches = (l) => parseInt(l.screen) || 14;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const box = (x, y, w, h, r, fill, line = 0) => html`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${line ? html`stroke="${INK}" stroke-width="${line}"` : ''}/>`;
const scene = (inside, label) => html`<svg class="art" viewBox="0 0 608 280" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}">${inside}</svg>`;

// What is on the screen: the laptop's own "about" window.
function desktop(l, look, mac, x, y, w, h) {
  const ww = Math.min(w - 40, 216), wh = 104, wx = x + (w - ww) / 2, wy = y + (h - wh) / 2 - (mac ? 2 : 6);
  const lines = [l.cpu || l.model || 'Your laptop', `${l.memory} RAM, ${l.storage}`, l.system];
  return html`<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">
    ${box(x, y, w, h, 0, look.paper)}
    <ellipse cx="${x + w * .2}" cy="${y + h}" rx="${w * .45}" ry="${h * .5}" fill="${look.hills[1]}"/><ellipse cx="${x + w * .85}" cy="${y + h}" rx="${w * .5}" ry="${h * .62}" fill="${look.hills[0]}"/>
    ${mac ? html`${box(x, y, w, 9, 0, '#fff')}${box(x + w / 2 - 56, y + h - 20, 112, 15, 5, '#fff')}${range(6).map((i) => box(x + w / 2 - 49 + i * 17, y + h - 17, 10, 9, 3, ['#bfd9ff', '#f5633a', '#bce5c4', '#ffd75e', '#59616c', '#b3261e'][i]))}`
      : html`${box(x, y + h - 15, w, 15, 0, '#fff')}${range(5).map((i) => box(x + w / 2 - 38 + i * 16, y + h - 12, 9, 9, 2, [INK, '#f5633a', '#7fb0ff', '#ffd75e', '#bce5c4'][i]))}`}
    ${box(wx, wy, ww, wh, mac ? 10 : 4, '#fff', 2)}
    ${mac ? ['#f5633a', '#ffd75e', '#bce5c4'].map((c, i) => html`<circle cx="${wx + 13 + i * 12}" cy="${wy + 13}" r="4" fill="${c}"/>`)
      : html`<path d="M${wx + ww - 44} ${wy + 13}h8M${wx + ww - 28} ${wy + 9}h8v8h-8zM${wx + ww - 13} ${wy + 9}l7 8m0-8l-7 8" fill="none" stroke="${INK}" stroke-width="1.5"/>`}
    <g fill="${INK}" text-anchor="middle"><text x="${x + w / 2}" y="${wy + 47}" font-size="19" font-weight="700">${lines[0].slice(0, 18)}</text><text x="${x + w / 2}" y="${wy + 69}" font-size="14">${lines[1]}</text><text x="${x + w / 2}" y="${wy + 89}" font-size="14">${lines[2]}</text></g></svg>`;
}

function front(l, look, mac) {
  const s = 1 + (inches(l) - 14) * .07;
  const w = 288 * s, h = 180 * s, x = 304 - w / 2, y = 226 - h, edge = mac ? 7 : 11;
  const thick = l.gpu && !mac ? 24 : mac ? 13 : 18;
  return html`${range(5).map((i) => box([26, 84, 470, 528, 540][i], [44, 104, 30, 88, 150][i], 46, 46, 10, '#d4e5ff'))}
    ${box(-5, 204, 618, 80, 0, '#fff')}<path d="M0 204h608" stroke="${INK}" stroke-width="3"/>
    ${l.charger ? html`<path d="M${304 + w / 2 + 22} ${232}C${w / 2 + 352} 262 ${w / 2 + 300} 262 ${w / 2 + 372} 246" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>${box(w / 2 + 366, 224, 42, 32, 7, mac ? '#fff' : '#59616c', 3)}` : ''}
    <g class="lid" data-hinge="226">${box(x, y, w, h + 4, mac ? 14 : 8, mac ? INK : look.body, 4)}${mac ? '' : box(x + 5, y + 5, w - 10, h - 8, 5, INK)}
      ${desktop(l, look, mac, x + edge, y + edge + (mac ? 0 : 2), w - edge * 2, h - edge * 2 - (mac ? 0 : 4))}
      <circle cx="304" cy="${y + (mac ? 3.5 : 7)}" r="1.8" fill="#8d96a3"/></g>
    <path d="M${x - 24} ${226 + thick}L${x - 8} 226H${x + w + 8}L${x + w + 24} ${226 + thick}z" fill="${look.body}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M274 230h60" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    ${l.gpu && !mac ? html`<path d="M${x + 4} ${240}h46M${x + w - 50} ${240}h46" stroke="#f5633a" stroke-width="5" stroke-linecap="round"/>` : ''}`;
}

function keyboard(l, look, mac) {
  const pad = inches(l) >= 15 && !mac; // wide laptops have number keys
  const x = pad ? 52 : 84, w = 608 - x * 2, cols = pad ? 18 : 14, step = (w - 36) / cols;
  const keys = range(5).flatMap((r) => range(cols).filter((c) => !(pad && c === 14)).filter((c) => !(r === 4 && c > 3 && c < 9)).map((c) => box(x + 18 + c * step, 30 + r * 23, step - 5, 18, 4, look.keys)));
  const pw = mac ? 190 : 140, mid = x + 18 + 7 * step;
  const name = l.cpu || l.model || '';
  return html`${box(x, 14, w, 252, mac ? 24 : 12, look.deck, 4)}${keys}${box(x + 18 + 4 * step, 122, step * 5 - 5, 18, 4, look.keys)}
    ${box(mid - pw / 2, 154, pw, mac ? 98 : 78, 8, look.body, 3)}${mac ? '' : html`<path d="M${mid} 214v18" stroke="${INK}" stroke-width="2"/>`}
    ${mac || !name ? '' : html`${box(x + 16, 222, Math.min(104, name.length * 7 + 14), 26, 4, '#fff', 2)}<text x="${x + 23}" y="239" font-size="11.5" font-weight="600" fill="${INK}" textLength="${Math.min(90, name.length * 7)}" lengthAdjust="spacingAndGlyphs">${name}</text>`}`;
}

function lid(l, look, mac) {
  const scratch = /scratch/i.test(l.notes || '');
  return html`${box(112, 18, 384, 244, mac ? 24 : 12, look.body, 4)}${mac ? html`<circle cx="304" cy="140" r="17" fill="#fff"/>` : box(264, 133, 80, 14, 4, look.deck)}
    ${l.gpu && !mac ? html`<path d="M132 60 176 38M132 220l44 22M476 60l-44-22M476 220l-44 22" stroke="#f5633a" stroke-width="6" stroke-linecap="round"/>` : ''}
    ${scratch ? html`<path d="m396 62 44 22m-30-26 22 30" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="418" cy="74" r="38" fill="none" stroke="#f5633a" stroke-width="5"/>` : ''}`;
}

const VIEWS = { front: [front, 'from the front'], keyboard: [keyboard, 'keyboard'], defects: [lid, 'lid'] };
export function drawLaptop(l, view = 'front') {
  const kind = kindOf(l);
  return scene(VIEWS[view][0](l, LOOKS[kind], kind === 'mac'), `Drawing of ${l.model || 'the laptop'}, ${VIEWS[view][1]}`);
}

// The small version for lists.
export function laptopIconFor(l) {
  const kind = kindOf(l), look = LOOKS[kind], mac = kind === 'mac';
  return html`<svg class="laptop-icon" viewBox="0 0 30 21" aria-hidden="true" stroke="${INK}" stroke-width="1.25"><rect x="5.42" y="1.25" width="19.17" height="13.33" rx="${mac ? 2.4 : 1}" fill="${look.paper}"/>
    <g stroke="none">${mac ? html`${box(6.2, 2.1, 17.6, 1.5, 0, '#fff')}${box(10.5, 11.3, 9, 1.7, .8, '#fff')}` : box(6.05, 11.9, 17.9, 2, 0, '#fff')}<circle cx="15" cy="7.4" r="2.3" fill="${look.hills[0]}"/></g>
    <path d="M1.67 18.75h26.66l-2.5-4.17H4.17z" fill="${look.body}" stroke-linejoin="round"/><path d="M12.5 17.08h5" stroke-linecap="round" ${l.gpu && !mac ? html`stroke="#f5633a"` : ''}/></svg>`;
}
