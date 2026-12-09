import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('Vercel rewrite adapter restores the original /api path', async t => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'stockia-adapter-'));
  process.env.VERCEL = '1';
  process.env.DATABASE_URL = `file:${path.join(tmpDir, 'test.db')}`;
  process.env.TURSO_DATABASE_URL = '';
  process.env.TURSO_AUTH_TOKEN = '';
  process.env.NODE_ENV = 'test';
  process.env.DEMO_MODE = 'true';

  const { default: handler } = await import('../api/index.js');
  const server = http.createServer((req, res) => handler(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    const { db } = await import('../server/db.js');
    await Promise.resolve(db.close());
    await rm(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => {});
  });

  // This is the URL Vercel produces after rewriting /api/health.
  const health = await fetch(`${baseUrl}/api?__path=health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');

  const publicRes = await fetch(`${baseUrl}/api?__path=public`);
  assert.equal(publicRes.status, 200);
  assert.equal((await publicRes.json()).settings.companyName, 'Stockia');

  // The legacy function path is also accepted.
  const legacyPath = await fetch(`${baseUrl}/api/index.js?__path=health`);
  assert.equal(legacyPath.status, 200);

  // Query strings are preserved while removing the internal __path parameter.
  const healthWithQuery = await fetch(`${baseUrl}/api?__path=health&probe=1`);
  assert.equal(healthWithQuery.status, 200);

  // Vercel forwards the public origin while the function may see an internal host.
  const login = await fetch(`${baseUrl}/api?__path=auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://stockia.example',
      'x-forwarded-host': 'stockia.example',
      'x-forwarded-proto': 'https',
    },
    body: JSON.stringify({ email: 'invalid', password: 'anything' }),
  });
  assert.equal(login.status, 400);
  assert.notEqual((await login.json()).error, 'No se permiten escrituras desde otro origen.');
});
