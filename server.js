// The shared website: serves docs/ and answers /api/* from one SQLite file,
// so every visitor sees the same laptops and rentals.
//   npm start        shared website with accounts and a database
//   npm run demo     the same demo that GitHub Pages shows
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createCore, randomHex, Problem } from './docs/core.js';

const WEB = join(import.meta.dirname, 'docs');
const DEMO = process.argv.includes('--demo');
const PORT = Number(process.env.PORT ?? 3000);
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA_DIR = process.env.DATA_DIR || join(import.meta.dirname, 'data');
const SESSION_DAYS = 14;

// ---- Database: each row is stored as JSON and kept in memory for reading.
function openStore() {
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(join(DATA_DIR, 'laptop-rental.db'));
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS rows (kind TEXT, id INTEGER, json TEXT NOT NULL, PRIMARY KEY (kind, id));
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);`);
  const data = { users: [], laptops: [], bookings: [] };
  for (const r of db.prepare('SELECT kind, json FROM rows ORDER BY id').all()) data[r.kind].push(JSON.parse(r.json));
  const write = db.prepare('INSERT OR REPLACE INTO rows VALUES (?, ?, ?)');
  const store = {
    all: (kind) => data[kind],
    get: (kind, id) => data[kind].find((x) => x.id === id),
    add(kind, row) { row.id = (data[kind].at(-1)?.id || 0) + 1; write.run(kind, row.id, JSON.stringify(row)); data[kind].push(row); return row; },
    put(kind, row) { write.run(kind, row.id, JSON.stringify(row)); data[kind][data[kind].findIndex((x) => x.id === row.id)] = row; return row; },
  };
  return { db, store };
}

// ---- Email: set SMTP_URL to send the confirm link for real.
let mailer = null;
if (!DEMO && process.env.SMTP_URL) mailer = (await import('nodemailer')).default.createTransport(process.env.SMTP_URL);
async function sendConfirmation(user, token) {
  const link = `${SITE_URL}/#confirm-${token}`;
  if (!mailer) return void console.log(`No SMTP_URL is set. Confirm link for ${user.email}: ${link}`);
  await mailer.sendMail({
    from: process.env.MAIL_FROM, to: user.email, subject: 'Confirm your Laptop Rental account',
    text: `Hello ${user.name},\n\nOpen this link to confirm your email:\n${link}\n\nIf you did not sign up, ignore this email.`,
  });
}

const { db, store } = DEMO ? {} : openStore();
const core = DEMO ? null : createCore({ store, sendConfirmation, adminEmail: process.env.ADMIN_EMAIL });

// ---- Sessions: the browser holds a random key, the database only its hash.
const digest = (token) => createHash('sha256').update(token).digest('hex');
const cookieOf = (req) => /(?:^|;\s*)session=([0-9a-f]{64})/.exec(req.headers.cookie || '')?.[1];
const setCookie = (res, token, days) => res.setHeader('set-cookie',
  `session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${SITE_URL.startsWith('https:') ? '; Secure' : ''}`);

// ---- At most 20 log-ins or sign-ups per address in 10 minutes.
const tries = new Map();
setInterval(() => tries.clear(), 600e3).unref();
function limit(req) {
  const ip = (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const n = (tries.get(ip) || 0) + 1;
  tries.set(ip, n);
  if (n > 20) throw new Problem('Too many tries. Wait 10 minutes.', 429);
}

async function readJson(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Problem('Send JSON.', 415);
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    if ((size += c.length) > 1_500_000) throw new Problem('The photos are too large.', 413);
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks)); } catch { throw new Problem('Send JSON.'); }
}

async function answer(req, res, name) {
  if (req.method !== 'POST') throw new Problem('Use POST.', 405);
  const args = await readJson(req);
  const token = cookieOf(req);
  if (name === 'logOut') {
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(digest(token));
    setCookie(res, '', 0);
    return null;
  }
  if (name === 'logIn' || name === 'signUp') limit(req);
  const session = token && db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires > ?').get(digest(token), Date.now());
  const result = await core.run(name, session?.user_id, args);
  if (name !== 'logIn') return result;
  const fresh = randomHex();
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(fresh), result.userId, Date.now() + SESSION_DAYS * 864e5);
  setCookie(res, fresh, SESSION_DAYS);
  return null;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const server = createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data:; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/api/') && core) {
      const result = await answer(req, res, path.slice(5));
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ result }));
    }
    if (path === '/config.js' && core) {
      res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-cache' });
      return res.end("export const MODE = 'server';\n");
    }
    const file = normalize(join(WEB, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(WEB + sep) || !TYPES[extname(file)]) throw new Problem('Not found.', 404);
    const body = await readFile(file).catch(() => { throw new Problem('Not found.', 404); });
    res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' });
    res.end(body);
  } catch (e) {
    const known = e instanceof Problem;
    if (!known && !(e instanceof URIError)) console.error(e);
    res.writeHead(known ? e.status : 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: known ? e.message : 'Something went wrong. Try again.' }));
  }
});
server.listen(PORT, () => console.log(`Laptop Rental (${DEMO ? 'demo' : 'shared website'}) is at http://localhost:${server.address().port}`));
