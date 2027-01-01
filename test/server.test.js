import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

async function start(dir) {
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: '0', DATA_DIR: dir, SMTP_URL: '', ADMIN_EMAIL: '' } });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  const wait = async (pattern) => { for (let i = 0; i < 200; i++) { const m = pattern.exec(log); if (m) return m[1]; await new Promise((r) => setTimeout(r, 25)); } throw new Error('No ' + pattern); };
  const url = await wait(/is at (\S+)/);
  return { url, wait, stop: () => new Promise((r) => { child.on('exit', r); child.kill(); }) };
}
function visitor(url) {
  let cookie = '';
  return async (name, args = {}, headers = { 'content-type': 'application/json' }) => {
    const res = await fetch(`${url}/api/${name}`, { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify(args) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, ...(await res.json()) };
  };
}

test('two visitors share one website, and it survives a restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rental-'));
  let s = await start(dir);
  const [owner, renter] = [visitor(s.url), visitor(s.url)];
  for (const [who, email] of [[owner, 'a@uni.ac.th'], [renter, 'b@uni.ac.th']]) {
    assert.equal((await who('signUp', { name: email[0], email, password: 'password1' })).status, 200);
    const token = await s.wait(new RegExp(`${email}: \\S+#confirm-(\\w+)`));
    await who('confirmEmail', { token });
    assert.equal((await who('logIn', { email, password: 'password1' })).result, null);
  }
  await owner('saveLaptop', { model: 'i5', memory: '8 GB', system: 'macOS', screen: '14 inch', storage: '512 GB', days: [0, 1, 2, 3, 4, 5, 6], from: 9, until: 18, place: 'Central Library', photos: {} });
  const date = new Date(Date.now() + 31 * 3600e3).toISOString().slice(0, 10); // tomorrow in Thailand
  const asked = await Promise.all([1, 2].map(() => renter('request', { laptopId: 1, date, start: 13, hours: 2 })));
  assert.deepEqual(asked.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await owner('lending')).result.requests.length, 1);
  assert.equal((await visitor(s.url)('myRentals')).status, 401);
  assert.equal((await renter('approve', { id: 1 })).status, 404);
  assert.equal((await renter('me', {}, { 'content-type': 'text/plain' })).status, 415);
  for (const path of ['/..%2fserver.js', '/%2e%2e/package.json', '/../data/laptop-rental.db']) assert.equal((await fetch(s.url + path)).status, 404);
  assert.match(await (await fetch(s.url + '/config.js')).text(), /server/);
  await s.stop();
  s = await start(dir);
  const again = visitor(s.url);
  await again('logIn', { email: 'b@uni.ac.th', password: 'password1' });
  assert.equal((await again('myRentals')).result.length, 1);
  await again('logOut');
  assert.equal((await again('me')).result, null);
  await s.stop();
});
