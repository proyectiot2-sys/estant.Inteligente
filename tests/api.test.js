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
      TURSO_DATABASE_URL: '',
      TURSO_AUTH_TOKEN: '',
      NODE_ENV: 'test',
      DEMO_MODE: 'true',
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

async function req(baseUrl, pathName, { method = 'GET', body, cookie, extraHeaders = {} } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  Object.assign(headers, extraHeaders);
  const res = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
}

test('QA Stockia: salud, auth, Mini-CMS, inventario, sensores, calibración, alertas y roles', async t => {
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

  const proxiedLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    extraHeaders: {
      Origin: 'https://stockia.example',
      'X-Forwarded-Host': 'stockia.example',
      'X-Forwarded-Proto': 'https',
    },
    body: { email: 'invalid', password: 'anything' },
  });
  assert.equal(proxiedLogin.status, 400);
  assert.equal(proxiedLogin.data.error, 'El correo no es válido.');

  // Unauthenticated access to protected routes must return 401
  const unauth = await req(baseUrl, '/api/dashboard');
  assert.equal(unauth.status, 401);

  // 2. Login as Demo Admin
  const login = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@stockia.local', password: 'DemoAdmin2026!' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'admin');
  const adminCookie = login.setCookie.split(';')[0];

  // 3. Edit Mini-CMS live + validation checks
  const badColor = await req(baseUrl, '/api/settings', {
    method: 'PUT',
    cookie: adminCookie,
    body: { primaryColor: 'red' },
  });
  assert.equal(badColor.status, 400);

  const cmsUpdate = await req(baseUrl, '/api/settings', {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      companyName: 'Aylen Market',
      headline: 'Control total de tu tienda',
      subtitle: 'Inventario web inteligente.',
      mission: 'Nuestra misión actualizada en vivo.',
      vision: 'Nuestra visión actualizada en vivo.',
      primaryColor: '#1d4ed8',
      contactEmail: 'contacto@aylen.pe',
      contactPhone: '+51 999 888 777',
      address: 'Av. Principal 123, Lima',
    },
  });
  assert.equal(cmsUpdate.status, 200);
  assert.equal(cmsUpdate.data.settings.companyName, 'Aylen Market');

  const pubAfter = await req(baseUrl, '/api/public');
  assert.equal(pubAfter.status, 200);
  assert.equal(pubAfter.data.settings.companyName, 'Aylen Market');
  assert.equal(pubAfter.data.settings.primaryColor, '#1d4ed8');
  assert.equal(pubAfter.data.settings.mission, 'Nuestra misión actualizada en vivo.');
  assert.equal(pubAfter.data.settings.contactPhone, '+51 999 888 777');
  assert.equal(cmsUpdate.data.settings.address, 'Av. Principal 123, Lima');

  // 4. Products & Shelves CRUD + Tare + Calibrate + Readings + Alerts
  const prod = await req(baseUrl, '/api/products', {
    method: 'POST',
    cookie: adminCookie,
    body: { name: 'Atún en conserva', sku: 'ATN-140', category: 'Alimentos', unitWeight: 140, description: 'Lata 140g' },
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

  const shelfUpdate = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}`, {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      name: 'Repisa C1',
      sensorId: 'TEST-C1',
      location: 'Pasillo D',
      productId: prod.data.product.id,
      capacity: 20,
      minStock: 5,
    },
  });
  assert.equal(shelfUpdate.status, 200);
  assert.equal(shelfUpdate.data.shelf.location, 'Pasillo D');

  // Deleting assigned product must return 409
  const delAssigned = await req(baseUrl, `/api/products/${prod.data.product.id}`, {
    method: 'DELETE',
    cookie: adminCookie,
  });
  assert.equal(delAssigned.status, 409);

  // Reading -> low_stock alert
  const reading = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/reading`, {
    method: 'POST',
    cookie: adminCookie,
    body: { weight: 420, motion: true, scenario: 'low' },
  });
  assert.equal(reading.status, 200);
  assert.equal(reading.data.shelf.quantity, 3);
  assert.equal(reading.data.shelf.status, 'low');

  // Reading -> unknown_weight anomaly preserves previous quantity
  const anomaly = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/reading`, {
    method: 'POST',
    cookie: adminCookie,
    body: { weight: 420, motion: false, scenario: 'unknown' },
  });
  assert.equal(anomaly.status, 200);
  assert.equal(anomaly.data.shelf.status, 'anomaly');
  assert.equal(anomaly.data.shelf.quantity, 3);
  assert.equal(anomaly.data.shelf.lastRawWeight, 420);

  // Calibrate & Tare
  const calibrate = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/calibrate`, {
    method: 'POST',
    cookie: adminCookie,
    body: { knownWeight: 140 },
  });
  assert.equal(calibrate.status, 200);
  assert.equal(calibrate.data.shelf.weight, 140);
  assert.equal(calibrate.data.shelf.quantity, 1);

  const alerts = await req(baseUrl, '/api/alerts', { cookie: adminCookie });
  assert.equal(alerts.status, 200);
  const lowAlert = alerts.data.alerts.find(a => a.shelfName === 'Repisa C1' && a.type === 'low_stock');
  assert.ok(lowAlert);
  assert.ok(alerts.data.alerts.some(a => a.shelfName === 'Repisa C1' && a.type === 'unknown_weight'));

  const markRead = await req(baseUrl, `/api/alerts/${lowAlert.id}/read`, {
    method: 'PUT',
    cookie: adminCookie,
  });
  assert.equal(markRead.status, 200);

  // 4b. Suppliers, product assignments and provider notifications
  const messageWithoutSupplier = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/supplier-message`, {
    method: 'POST',
    cookie: adminCookie,
    body: { channel: 'record' },
  });
  assert.equal(messageWithoutSupplier.status, 409);

  const supplier = await req(baseUrl, '/api/suppliers', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'Proveedor de Prueba',
      contactName: 'Lucía Ramos',
      email: 'ventas@proveedor.test',
      phone: '+51 900 111 222',
      notes: 'Entrega en 24 horas.',
    },
  });
  assert.equal(supplier.status, 201);
  assert.equal(supplier.data.supplier.name, 'Proveedor de Prueba');

  const assignSupplier = await req(baseUrl, `/api/products/${prod.data.product.id}`, {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      name: 'Atún en conserva', sku: 'ATN-140', category: 'Alimentos', unitWeight: 140,
      description: 'Lata 140g', supplierId: supplier.data.supplier.id,
    },
  });
  assert.equal(assignSupplier.status, 200);
  assert.equal(assignSupplier.data.product.supplier.name, 'Proveedor de Prueba');

  const shelvesWithSupplier = await req(baseUrl, '/api/shelves', { cookie: adminCookie });
  const linkedShelf = shelvesWithSupplier.data.shelves.find(s => s.id === shelf.data.shelf.id);
  assert.equal(linkedShelf.supplier.name, 'Proveedor de Prueba');

  const recordedMessage = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/supplier-message`, {
    method: 'POST',
    cookie: adminCookie,
    body: { channel: 'record' },
  });
  assert.equal(recordedMessage.status, 201);
  assert.ok(recordedMessage.data.message.message.includes('Atún en conserva'));
  assert.equal(recordedMessage.data.links.email.startsWith('mailto:'), true);

  const whatsappMessage = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/supplier-message`, {
    method: 'POST',
    cookie: adminCookie,
    body: { channel: 'whatsapp', message: 'Hola, necesitamos reponer café.' },
  });
  assert.equal(whatsappMessage.status, 201);
  assert.equal(whatsappMessage.data.links.whatsapp.startsWith('https://wa.me/51900111222'), true);

  const invalidChannel = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/supplier-message`, {
    method: 'POST',
    cookie: adminCookie,
    body: { channel: 'sms' },
  });
  assert.equal(invalidChannel.status, 400);

  const messageHistory = await req(baseUrl, '/api/supplier-messages', { cookie: adminCookie });
  assert.equal(messageHistory.status, 200);
  assert.ok(messageHistory.data.messages.some(m => m.productName === 'Atún en conserva'));

  // Dashboard & Movements
  const dash = await req(baseUrl, '/api/dashboard', { cookie: adminCookie });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.stats.totalShelves >= 1);
  assert.ok(Array.isArray(dash.data.trend));

  const movs = await req(baseUrl, '/api/movements', { cookie: adminCookie });
  assert.equal(movs.status, 200);
  assert.ok(movs.data.movements.some(m => m.shelfName === 'Repisa C1'));

  // 5. Role-based permissions: viewer cannot modify Mini-CMS or create products
  const viewerLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'viewer@stockia.local', password: 'DemoViewer2026!' },
  });
  assert.equal(viewerLogin.status, 200);
  const viewerCookie = viewerLogin.setCookie.split(';')[0];

  const forbiddenSettings = await req(baseUrl, '/api/settings', {
    method: 'PUT',
    cookie: viewerCookie,
    body: { companyName: 'Intruso' },
  });
  assert.equal(forbiddenSettings.status, 403);

  const forbiddenProduct = await req(baseUrl, '/api/products', {
    method: 'POST',
    cookie: viewerCookie,
    body: { name: 'X', sku: 'X-1', category: 'Alimentos', unitWeight: 100 },
  });
  assert.equal(forbiddenProduct.status, 403);

  const forbiddenSupplier = await req(baseUrl, '/api/suppliers', {
    method: 'POST',
    cookie: viewerCookie,
    body: { name: 'Proveedor no autorizado' },
  });
  assert.equal(forbiddenSupplier.status, 403);

  const forbiddenMessage = await req(baseUrl, `/api/shelves/${shelf.data.shelf.id}/supplier-message`, {
    method: 'POST',
    cookie: viewerCookie,
    body: { channel: 'record' },
  });
  assert.equal(forbiddenMessage.status, 403);
});
