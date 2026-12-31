import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createAdminSessions, createLoginLimiter } from '../server/admin-sessions.mjs';
import { createStatsStore } from '../server/stats-store.mjs';

async function fixture() {
  const directory = await mkdtemp(join(process.cwd(), 'work/server-test-'));
  const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DATA_DIR: directory, ADMIN_TOKEN: 'local-regression-token' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Test server did not start')); }, 10000);
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
    child.once('error', (error) => { clearTimeout(timeout); reject(error); });
    child.once('exit', (code) => { if (!output.includes('New Year server')) { clearTimeout(timeout); reject(new Error('Test server exited: ' + code)); } });
  });
  return { child, directory, url, async close() {
    const closed = once(child, 'exit'); child.kill('SIGTERM'); await closed;
    await rm(directory, { recursive: true, force: true });
  } };
}

test('HTTP errors are contained, invalid bodies are rejected, missing JS is not HTML, and the server stays usable', async (t) => {
  const server = await fixture(); t.after(() => server.close());
  for (const body of ['null', '[]', 'invalid json', '"' + 'x'.repeat(5000) + '"']) {
    const response = await fetch(server.url + '/api/stats/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    assert.equal(response.status, body.length > 4096 ? 413 : 400);
  }
  assert.equal((await fetch(server.url + '/%FF')).status, 400);
  assert.equal((await fetch(server.url + '/api/admin/stats', { headers: { cookie: 'ny_admin=%' } })).status, 400);
  const missing = await fetch(server.url + '/missing.js');
  assert.equal(missing.status, 404); assert.match(missing.headers.get('content-type'), /json/);
  const home = await fetch(server.url); assert.equal(home.status, 200); assert.match(await home.text(), /<title>/);
});

test('admin login is throttled and normal sessions can access stats and log out', async (t) => {
  const server = await fixture(); t.after(() => server.close());
  const login = (token) => fetch(server.url + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
  const authenticated = await login('local-regression-token'); assert.equal(authenticated.status, 200);
  const cookie = authenticated.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  const session = cookie.split(';')[0];
  assert.equal((await fetch(server.url + '/api/admin/stats', { headers: { cookie: session } })).status, 200);
  assert.equal((await fetch(server.url + '/api/admin/logout', { method: 'POST', headers: { cookie: session } })).status, 200);
  assert.equal((await fetch(server.url + '/api/admin/stats', { headers: { cookie: session } })).status, 401);
  for (let index = 0; index < 4; index++) assert.equal((await login('incorrect')).status, 401);
  const blocked = await login('incorrect'); assert.equal(blocked.status, 429); assert(Number(blocked.headers.get('retry-after')) > 0);
});

test('server-side sessions expire independently of browser cookie expiry and limiter windows reset', () => {
  let time = 0;
  const sessions = createAdminSessions({ ttlMs: 1000, now: () => time });
  sessions.add('session'); assert.equal(sessions.has('session'), true);
  time = 1000; assert.equal(sessions.has('session'), false);
  const limiter = createLoginLimiter({ attempts: 2, windowMs: 1000, now: () => time });
  assert(limiter.check('client').allowed); assert(limiter.check('client').allowed); assert.equal(limiter.check('client').allowed, false);
  time = 2000; assert(limiter.check('client').allowed);
});

test('statistics batch writes preserve concurrent visitors, deduplicate UV and survive reload', async (t) => {
  const directory = await mkdtemp(join(process.cwd(), 'work/stats-test-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'stats.json');
  const store = await createStatsStore(file, { flushDelayMs: 60000 });
  for (let index = 0; index < 100; index++) store.recordHit('visitor-' + index % 10);
  await assert.rejects(access(file));
  await Promise.all([store.flush(), store.flush()]);
  const restored = await createStatsStore(file);
  assert.equal(restored.summary().totalPv, 100); assert.equal(restored.summary().totalUv, 10);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).totalPv, 100);
});

test('graceful server shutdown flushes pending statistics', async (t) => {
  const server = await fixture();
  t.after(() => rm(server.directory, { recursive: true, force: true }));
  await fetch(server.url + '/api/stats/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'visitor-12345678' }) });
  const exited = once(server.child, 'exit'); server.child.kill('SIGTERM'); await exited;
  assert.equal(JSON.parse(await readFile(join(server.directory, 'stats.json'), 'utf8')).totalPv, 1);
});
