import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../docs/core.js';
import { RULES, at, daysText } from '../docs/rules.js';

const PHOTO = 'data:image/jpeg;base64,AAAA';
const MON = '2026-01-05';

async function setup() {
  const data = { users: [], laptops: [], bookings: [] };
  const store = {
    all: (k) => data[k], get: (k, id) => data[k].find((x) => x.id === id),
    add(k, r) { r.id = data[k].length + 1; data[k].push(r); return r; },
    put(k, r) { data[k][r.id - 1] = r; return r; },
  };
  const clock = { now: at('2026-01-02', 8) };
  const core = createCore({ store, now: () => clock.now, adminEmail: 'admin@uni.ac.th', sendConfirmation: (_, token) => ({ token }) });
  const join = async (name) => {
    const { token } = await core.run('signUp', null, { name, email: `${name}@uni.ac.th`, password: 'password1' });
    await core.run('confirmEmail', null, { token });
    return (await core.run('logIn', null, { email: `${name}@uni.ac.th`, password: 'password1' })).userId;
  };
  const [owner, renter, other, admin] = [await join('owner'), await join('renter'), await join('other'), await join('admin')];
  const laptop = { model: 'i5 laptop', memory: '8 GB', system: 'Windows 11', screen: '14 inch', storage: '512 GB', gpu: false, charger: true, days: [1, 2, 3, 4, 5], from: 9, until: 18, place: RULES.places[0], notes: '', photos: {} };
  await core.run('saveLaptop', owner, laptop);
  return { core, clock, data, laptop, owner, renter, other, admin, ask: (who = renter, more = {}) => core.run('request', who, { laptopId: 1, date: MON, start: 13, hours: 4, ...more }) };
}

test('a whole rental: the renter pays 600, the owner gets 80 and the platform 20', async () => {
  const s = await setup();
  const b = await s.ask();
  assert.equal(b.total, 600);
  await assert.rejects(s.core.run('pay', s.renter, { id: 1 }), /changed/);
  await s.core.run('approve', s.owner, { id: 1 });
  await s.core.run('pay', s.renter, { id: 1 });
  await assert.rejects(s.core.run('pickUp', s.renter, { id: 1, photo: PHOTO }), /15 minutes/);
  s.clock.now = at(MON, 13);
  await assert.rejects(s.core.run('pickUp', s.renter, { id: 1 }), /photo/);
  await s.core.run('pickUp', s.renter, { id: 1, photo: PHOTO });
  await s.core.run('giveBack', s.renter, { id: 1, photo: PHOTO });
  await s.core.run('allGood', s.owner, { id: 1 });
  assert.equal((await s.core.run('lending', s.owner)).earned, 80);
  const report = await s.core.run('admin', s.admin);
  assert.deepEqual(report.months, [{ month: '2026-01', rentals: 1, rent: 100, fee: 20 }]);
  assert.deepEqual(report.payouts, [{ id: s.owner, name: 'owner', amount: 80 }]);
  await s.core.run('markPaidOut', s.admin, { ownerId: s.owner, amount: 80 });
  assert.deepEqual((await s.core.run('admin', s.admin)).payouts, []);
});

test('the same hour cannot be booked twice, and a cancelled hour is free again', async () => {
  const s = await setup();
  await s.ask();
  await assert.rejects(s.ask(s.other, { start: 16, hours: 2 }), /16:00 was just taken/);
  const search = { date: MON, start: 13, hours: 1, place: RULES.places[0] };
  assert.equal((await s.core.run('search', null, search)).length, 0);
  await s.core.run('cancel', s.renter, { id: 1 });
  assert.equal((await s.core.run('search', null, search)).length, 1);
});

test('closed days, past days, odd hours and your own laptop are refused', async () => {
  const s = await setup();
  await assert.rejects(s.ask(s.renter, { date: '2026-01-04' }), /taken/);
  await assert.rejects(s.ask(s.renter, { date: '2026-01-01' }), /two weeks/);
  await assert.rejects(s.ask(s.renter, { start: 16, hours: 4 }), /between/);
  await assert.rejects(s.ask(s.renter, { hours: 0 }), /between/);
  await assert.rejects(s.ask(s.owner), /own laptop/);
  await assert.rejects(s.ask(null), /Log in/);
});

test('people can only act on what is theirs', async () => {
  const s = await setup();
  await s.ask();
  for (const [name, who] of [['approve', s.renter], ['reject', s.other], ['cancel', s.other], ['pay', s.other], ['rental', s.other]])
    await assert.rejects(s.core.run(name, who, { id: 1 }), { status: 404 }, name);
  for (const name of ['myLaptop', 'deleteLaptop']) await assert.rejects(s.core.run(name, s.renter, { id: 1 }), { status: 404 });
  await assert.rejects(s.core.run('saveLaptop', s.renter, { ...s.laptop, id: 1 }), { status: 404 });
  for (const name of ['admin', 'suspend', 'settle', 'markPaidOut']) await assert.rejects(s.core.run(name, s.owner, { id: 1 }), { status: 403 });
  await assert.rejects(s.core.run('deleteLaptop', s.owner, { id: 1 }), /open rentals/);
  await assert.rejects(s.core.run('constructor', s.owner), { status: 404 });
});

test('unanswered and unused rentals run out', async () => {
  const s = await setup();
  await s.ask();
  s.clock.now = at(MON, 13);
  assert.equal((await s.core.run('myRentals', s.renter))[0].state, 'expired');
  await assert.rejects(s.core.run('approve', s.owner, { id: 1 }), /changed/);
});

test('damage: the deposit can go to the owner', async () => {
  const s = await setup();
  await s.ask();
  s.data.bookings[0].status = 'returned';
  await s.core.run('reportProblem', s.owner, { id: 1, problem: 'Broken screen' });
  await s.core.run('settle', s.admin, { id: 1, depositTo: 'owner' });
  assert.equal((await s.core.run('admin', s.admin)).payouts[0].amount, 580);
});

test('accounts: university email, confirm link, password and suspension', async () => {
  const s = await setup();
  const signUp = (email, password = 'password1') => s.core.run('signUp', null, { name: 'x', email, password });
  await assert.rejects(signUp('x@gmail.com'), /university email/);
  await assert.rejects(signUp('x@fakeac.th'), /university email/);
  await assert.rejects(signUp('x@uni.ac.th', 'short'), /8 characters/);
  await assert.rejects(signUp('OWNER@uni.ac.th'), /already has/);
  await signUp('x@uni.ac.th');
  await assert.rejects(s.core.run('logIn', null, { email: 'x@uni.ac.th', password: 'password1' }), /link in your email/);
  await assert.rejects(s.core.run('logIn', null, { email: 'owner@uni.ac.th', password: 'wrong-one' }), /wrong/);
  await s.core.run('suspend', s.admin, { id: s.owner, suspended: true });
  await assert.rejects(s.core.run('logIn', null, { email: 'owner@uni.ac.th', password: 'password1' }), /suspended/);
  await assert.rejects(s.core.run('lending', s.owner), { status: 401 });
  await assert.rejects(s.ask(), /no longer listed/);
  const shown = JSON.stringify(await s.core.run('admin', s.admin));
  assert.ok(!/hash|salt|token/.test(shown));
});

test('day names read naturally', () => {
  assert.equal(daysText([5, 1, 2, 3, 4]), 'Mon to Fri');
  assert.equal(daysText([1, 3]), 'Mon, Wed');
  assert.equal(daysText([0, 6]), 'Sat, Sun');
  assert.equal(daysText([0, 1, 2, 3, 4, 5, 6]), 'Every day');
});
