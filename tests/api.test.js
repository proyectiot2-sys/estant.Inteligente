import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function startServer(dbPath) {
  const proc = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: `file:${dbPath}`,
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const baseUrl = await new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`Server start timeout. Output: ${out}`)), 10000);
    proc.stdout.on('data', chunk => {
      out += chunk.toString();
      const match = out.match(/en puerto (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    proc.stderr.on('data', chunk => {
      out += chunk.toString();
    });
    proc.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Server exited early (${code}): ${out}`));
    });
  });

  return { proc, baseUrl };
}

async function req(baseUrl, pathName, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
}

test('Stockia API: salud, Mini-CMS editable en vivo, inventario y alertas', async t => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'stockia-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const { proc, baseUrl } = await startServer(dbPath);

  t.after(async () => {
    proc.kill('SIGTERM');
    await new Promise(r => proc.on('exit', r));
    await rm(tmpDir, { recursive: true, force: true });
  });

  // 1. Health & Public Mini-CMS
  const health = await req(baseUrl, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.demoMode, true);

  const pubBefore = await req(baseUrl, '/api/public');
  assert.equal(pubBefore.status, 200);
  assert.equal(pubBefore.data.settings.companyName, 'Stockia');

  // 2. Login as Demo Admin
  const login = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@stockia.local', password: 'DemoAdmin2026!' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'admin');
  const adminCookie = login.setCookie.split(';')[0];

  // 3. Edit Mini-CMS live and verify /api/public reflects it
  const cmsUpdate = await req(baseUrl, '/api/settings', {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      companyName: 'Aylen Market',
      headline: 'Control total de tu tienda',
      mission: 'Nuestra misión actualizada en vivo.',
      vision: 'Nuestra visión actualizada en vivo.',
      primaryColor: '#1d4ed8',
      contactEmail: 'contacto@aylen.pe',
    },
  });
  assert.equal(cmsUpdate.status, 200);
  assert.equal(cmsUpdate.data.settings.companyName, 'Aylen Market');

  const pubAfter = await req(baseUrl, '/api/public');
  assert.equal(pubAfter.status, 200);
  assert.equal(pubAfter.data.settings.companyName, 'Aylen Market');
  assert.equal(pubAfter.data.settings.primaryColor, '#1d4ed8');
  assert.equal(pubAfter.data.settings.mission, 'Nuestra misión actualizada en vivo.');

  // 4. Create Product + Shelf + Simulated Reading -> Alert
  const prod = await req(baseUrl, '/api/products', {
    method: 'POST',
    cookie: adminCookie,
    body: { name: 'Café Molido', sku: 'CAF-250', category: 'Alimentos', unitWeight: 250, description: 'Bolsa 250g' },
  });
  assert.equal(prod.status, 201);

  const shelf = await req(baseUrl, '/api/shelves', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'Repisa C1',
      sensorId: 'TEST-C1',
      location: 'Pasillo C',
      productId: prod.data.product.id,
      capacity: 20,
      minStock: 5,
    },
  });
  assert.equal(shelf.status, 201);

  const reading = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/reading`, {
    method: 'POST',
    cookie: adminCookie,
    body: { weight: 500, motion: true, scenario: 'low' },
  });
  assert.equal(reading.status, 200);
  assert.equal(reading.data.shelf.quantity, 2);
  assert.equal(reading.data.shelf.status, 'low');

  const alerts = await req(baseUrl, '/api/alerts', { cookie: adminCookie });
  assert.equal(alerts.status, 200);
  assert.ok(alerts.data.alerts.some(a => a.shelfName === 'Repisa C1' && a.type === 'low_stock'));

  // 5. Viewer cannot modify Mini-CMS settings
  const viewerLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'viewer@stockia.local', password: 'DemoViewer2026!' },
  });
  assert.equal(viewerLogin.status, 200);
  const viewerCookie = viewerLogin.setCookie.split(';')[0];

  const forbidden = await req(baseUrl, '/api/settings', {
    method: 'PUT',
    cookie: viewerCookie,
    body: { companyName: 'Intruso' },
  });
  assert.equal(forbidden.status, 403);
});
