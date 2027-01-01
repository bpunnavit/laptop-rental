// The demo: runs core.js inside the browser with sample students and laptops.
import { createCore } from './core.js';
import { RULES, today, addDays, weekday, at } from './rules.js';

const KEY = 'laptop-rental-demo-1';
const SESSION = KEY + '-user';
let memory = {}; // used when the browser blocks localStorage
const read = (k) => { try { return localStorage.getItem(k) ?? memory[k]; } catch { return memory[k]; } };
const write = (k, v) => {
  memory[k] = v;
  try { localStorage.setItem(k, v); } catch (e) {
    if (e.name === 'QuotaExceededError') throw new Error('This browser is out of space for the demo. Reset the demo on the Account page.');
  }
};
const erase = (k) => { delete memory[k]; try { localStorage.removeItem(k); } catch { /* blocked */ } };

// What each sample laptop is, beyond what the wireframe shows.
const DETAILS = {
  'i5 laptop': { cpu: 'Intel Core i5', notes: 'Good for essays, slides and video calls.' },
  'MacBook Air': { cpu: 'Apple M1', notes: 'Light and quiet. USB-C ports only.' },
  'i7 laptop': { cpu: 'Intel Core i7', notes: 'Good for CAD, 3D and video editing. Heavier than the others.' },
  'Ryzen 5 laptop': { cpu: 'AMD Ryzen 5', notes: 'Good for coding with many programs open.' },
};
let data;
function load() {
  data = JSON.parse(read(KEY) || 'null') || seed();
  // Visitors who used the demo before these details existed get them too.
  for (const l of data.laptops) if (l.id <= 5 && l.cpu === undefined && DETAILS[l.model]) Object.assign(l, { ...DETAILS[l.model], notes: l.notes || DETAILS[l.model].notes });
}
const store = {
  all: (kind) => data[kind],
  get: (kind, id) => data[kind].find((x) => x.id === id),
  add(kind, row) { row.id = (data[kind].at(-1)?.id || 0) + 1; data[kind].push(row); return row; },
  put(kind, row) { data[kind][data[kind].findIndex((x) => x.id === row.id)] = row; return row; },
};
const core = createCore({ store, sendConfirmation: (_, token) => ({ demoToken: token }) });

export const DEMO_STUDENT = 1;
export const DEMO_ADMIN = 2;

function seed() {
  const now = Date.now();
  const first = today(now);
  const openDays = Array.from({ length: 12 }, (_, i) => addDays(first, i + 1)).filter((d) => weekday(d) % 6);
  const pastDays = Array.from({ length: 12 }, (_, i) => addDays(first, -i - 1)).filter((d) => weekday(d) % 6);
  const people = ['Demo student', 'Demo admin', 'Ploy', 'Krit', 'Nan', 'Beam', 'Fah'];
  const users = people.map((name, i) => ({
    id: i + 1, name, email: `${name.toLowerCase().replace(' ', '.')}@student.example.ac.th`,
    salt: '', hash: '', token: null, confirmed: true, suspended: false, admin: i === 1, sample: true, createdAt: now,
  }));
  const week = [1, 2, 3, 4, 5];
  const pc = { system: 'Windows 11', screen: '14 inch', storage: '512 GB', gpu: false, charger: true, days: week, from: 9, until: 18, notes: '', photos: {}, price: RULES.pricePerHour };
  const laptops = [
    { ...pc, ownerId: 3, model: 'i5 laptop', memory: '8 GB', place: 'Central Library' },
    { ...pc, ownerId: 4, model: 'MacBook Air', memory: '8 GB', system: 'macOS', screen: '13 inch', storage: '256 GB', place: 'Main Canteen' },
    { ...pc, ownerId: 5, model: 'i7 laptop', memory: '16 GB', screen: '15 inch', gpu: true, place: 'Engineering Faculty' },
    { ...pc, ownerId: 6, model: 'Ryzen 5 laptop', memory: '16 GB', place: 'Student Dormitory', days: [0, 1, 2, 3, 4, 5, 6] },
    { ...pc, ownerId: 1, model: 'i5 laptop', memory: '8 GB', place: 'Student Dormitory', notes: 'Small scratch on the lid.' },
  ].map((l, i) => ({ ...l, ...DETAILS[l.model], notes: l.notes || DETAILS[l.model].notes, id: i + 1, createdAt: now }));

  const bookings = [];
  const book = (laptopId, renterId, date, start, hours, status, more = {}) => bookings.push({
    id: bookings.length + 1, laptopId, renterId, date, start, hours, status,
    price: RULES.pricePerHour, deposit: RULES.deposit, createdAt: now, sample: true, ...more,
  });
  // The demo student's own rentals, as in the wireframe.
  const hour = Math.floor((now - at(first, 0)) / 3600e3);
  book(3, 1, first, Math.min(Math.max(hour - 2, 0), 20), 4, 'inuse', { pickedUpAt: now });
  book(1, 1, openDays[1], 13, 4, 'approved');
  book(2, 1, openDays[2], 9, 3, 'waiting');
  book(1, 1, pastDays[0], 13, 2, 'done', { depositTo: 'renter', doneAt: now });
  // Requests, a return and six finished rentals for the student's own laptop.
  book(5, 7, openDays[3], 13, 4, 'waiting');
  book(5, 6, pastDays[0], 9, 2, 'returned');
  for (let i = 0; i < 6; i++) book(5, 3 + (i % 5), pastDays[i + 1], 13, 4, 'done', { depositTo: 'renter', doneAt: now });
  book(2, 7, pastDays[1], 10, 3, 'problem', { problem: 'The space bar is stuck since the return.' });
  // Other students' rentals, so the hour keys are not all free.
  for (const day of openDays) {
    book(1, 7, day, 9, 2, 'paid');
    if (day !== openDays[2]) book(2, 7, day, 12, 1, 'paid');
    book(3, 7, day, 9, 1, 'paid');
    book(3, 6, day, 17, 1, 'paid');
  }
  return { users, laptops, bookings };
}

// Sample people cannot press buttons, so the demo answers for them.
function sampleOwnersAnswer() {
  for (const b of data.bookings) {
    const owner = store.get('users', store.get('laptops', b.laptopId).ownerId);
    if (b.sample && b.status !== 'returned') continue;
    if (!owner.sample || owner.id === DEMO_STUDENT) continue;
    if (b.status === 'waiting' && Date.now() - b.createdAt > 4000) b.status = 'approved';
    if (b.status === 'returned' && Date.now() - (b.returnedAt || 0) > 4000)
      Object.assign(b, { status: 'done', depositTo: 'renter', doneAt: Date.now() });
  }
}

export async function call(name, args) {
  load(); // another tab may have changed it
  sampleOwnersAnswer();
  if (name === 'logOut') return erase(SESSION);
  if (name === 'demoLogIn') return write(SESSION, String(args.id));
  if (name === 'demoReset') { erase(SESSION); return erase(KEY); }
  const result = await core.run(name, Number(read(SESSION)) || 0, args);
  write(KEY, JSON.stringify(data));
  if (name === 'logIn') { write(SESSION, String(result.userId)); return null; }
  return result;
}
