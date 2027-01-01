// Business rules in one place. Change the numbers here and both the website
// and the server follow.
export const RULES = {
  pricePerHour: 25, // THB, from the business impact analysis
  platformFee: 0.2, // 20%, from the business impact analysis
  deposit: 500, // THB, from the wireframe

  // The campus day. Hour keys run from 9:00 to 17:00, so rentals end by 18:00.
  openHour: 9,
  closeHour: 18,
  daysAhead: 14,

  // Listed in order along the campus, so "nearest first" can compare them.
  // ASSUMPTION: the real distances are not in the project files.
  places: ['Central Library', 'Main Canteen', 'Engineering Faculty', 'Student Dormitory'],

  memory: ['4 GB', '8 GB', '16 GB', '32 GB'],
  systems: ['Windows 11', 'Windows 10', 'macOS', 'Linux'],
  screens: ['13 inch', '14 inch', '15 inch', '16 inch'],
  storage: ['128 GB', '256 GB', '512 GB', '1 TB'],

  // ASSUMPTION: which university is not in the project files, so any address
  // ending in one of these is accepted. Put your own domain here.
  emailEndings: ['ac.th', 'edu'],

  // ASSUMPTION: a renter can pick up this many minutes before the start time.
  pickupEarlyMinutes: 15,
};

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// All dates are Thailand time (UTC+7, no daylight saving), wherever the
// visitor's own clock is set. Dates are 'YYYY-MM-DD' strings.
const OFFSET = 7 * 3600e3;
export const today = (now) => new Date(now + OFFSET).toISOString().slice(0, 10);
export const at = (date, hour) => Date.parse(date + 'T00:00:00Z') - OFFSET + hour * 3600e3;
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekday = (date) => new Date(date + 'T00:00:00Z').getUTCDay();
export const isDate = (d) =>
  typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && addDays(d, 0) === d;
export const dayText = (date) => `${DAY_NAMES[weekday(date)]} ${+date.slice(8)} ${MONTHS[+date.slice(5, 7) - 1]}`;
export const monthText = (month) => `${MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
export const hourText = (h) => `${h}:00`;
export const hoursText = (n) => `${n} hour${n === 1 ? '' : 's'}`;
export const spanText = (start, hours) => `${hourText(start)} to ${hourText(start + hours)}`;

export const split = (rent) => {
  const fee = Math.round(rent * RULES.platformFee);
  return { rent, fee, owner: rent - fee };
};

export function daysText(days) {
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d));
  if (order.length === 7) return 'Every day';
  const spot = order.map((d) => (d + 6) % 7);
  const unbroken = spot.every((d, i) => !i || d === spot[i - 1] + 1);
  return unbroken && order.length > 2
    ? `${DAY_NAMES[order[0]]} to ${DAY_NAMES[order.at(-1)]}`
    : order.map((d) => DAY_NAMES[d]).join(', ');
}
