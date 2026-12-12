import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  db, demoMode, databaseKind, SESSION_MS, defaultSettings, initializeDatabase,
  execute, one, writeTransaction, fail, hashPassword, verifyPassword, publicUser,
  getSettings, getShelves, shelfRow, shelfJSON, productJSON, getProducts, productRow, getMovements,
  getAlerts, movementJSON, recordReading, transformShelf, syncStockAlerts,
  getSuppliers, supplierRow, getSupplierMessages, supplierMessageJSON,
} from './db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) {
  if (typeof process.loadEnvFile !== 'function') throw new Error('Se requiere una versión de Node compatible con process.loadEnvFile.');
  process.loadEnvFile(envFile);
}
const cookieName = 'stockia_session';
const tokenHash = value => createHash('sha256').update(value).digest('hex');
const roles = ['admin', 'operator', 'viewer'];
const connections = new Set();
const app = express();
app.disable('x-powered-by');
// Vercel terminates TLS and forwards the client IP in X-Forwarded-For.
app.set('trust proxy', 1);
app.use(helmet());
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin) {
    try {
      const origin = new URL(req.headers.origin);
      // req.hostname omits the port, which breaks local dev on :3001/:5173.
      // Prefer the full forwarded host when trusting the proxy, then Host.
      const forwarded = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
      const host = forwarded || req.headers.host || req.hostname;
      const own = new URL(`${req.protocol}://${host}`);
      if (!['https:', 'http:'].includes(origin.protocol) || origin.origin !== own.origin) {
        return res.status(403).json({ error: 'No se permiten escrituras desde otro origen.' });
      }
    } catch {
      return res.status(403).json({ error: 'El origen de la solicitud no es válido.' });
    }
  }
  next();
});
app.use(express.json({ limit: '1mb', strict: true }));

function object(body, allowed, required = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Envía un objeto JSON válido.');
  const extra = Object.keys(body).find(key => !allowed.includes(key));
  if (extra) fail(400, `Campo no permitido: ${extra}.`);
  for (const key of required) if (!Object.hasOwn(body, key)) fail(400, `Falta el campo ${key}.`);
  return body;
}
function text(value, label, max = 120, min = 1) {
  if (typeof value !== 'string') fail(400, `${label} debe ser texto.`);
  const result = value.trim();
  if (result.length < min || result.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)) {
    fail(400, `${label} debe tener entre ${min} y ${max} caracteres válidos.`);
  }
  return result;
}
function number(value, label, min, max = 1000000, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) {
    fail(400, `${label} debe ser ${integer ? 'un entero' : 'un número'} entre ${min} y ${max}.`);
  }
  return value;
}
function email(value) {
  const result = text(value, 'Correo', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail(400, 'El correo no es válido.');
  return result;
}
function password(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 256) fail(400, 'La contraseña debe tener entre 12 y 256 caracteres.');
  return value;
}
function role(value) {
  if (!roles.includes(value)) fail(400, 'El rol debe ser admin, operator o viewer.');
  return value;
}
function productBody(body) {
  object(body, ['name', 'sku', 'category', 'unitWeight', 'description', 'supplierId'], ['name', 'sku', 'category', 'unitWeight']);
  return { name: text(body.name, 'Nombre'), sku: text(body.sku, 'SKU', 64),
    category: text(body.category, 'Categoría', 80), unitWeight: number(body.unitWeight, 'Peso unitario', 0.001),
    description: body.description === undefined ? '' : text(body.description, 'Descripción', 2000, 0),
    supplierId: body.supplierId === undefined ? undefined
      : body.supplierId === null || body.supplierId === '' ? null : text(body.supplierId, 'Proveedor', 100) };
}
function supplierBody(body) {
  object(body, ['name', 'contactName', 'email', 'phone', 'notes'], ['name']);
  const result = {
    name: text(body.name, 'Nombre del proveedor'),
    contactName: body.contactName === undefined ? '' : text(body.contactName, 'Contacto', 120, 0),
    email: '',
    phone: body.phone === undefined ? '' : text(body.phone, 'Teléfono', 40, 0),
    notes: body.notes === undefined ? '' : text(body.notes, 'Notas', 500, 0),
  };
  if (body.email !== undefined && body.email !== '') result.email = email(body.email);
  if (result.phone && !/^[+()0-9\s.-]{6,40}$/.test(result.phone)) {
    fail(400, 'El teléfono debe contener entre 6 y 40 dígitos o caracteres de marcado.');
  }
  return result;
}
function supplierMessageBody(body) {
  object(body, ['channel', 'message'], ['channel']);
  if (!['whatsapp', 'email', 'record'].includes(body.channel)) fail(400, 'El canal debe ser whatsapp, email o record.');
  return { channel: body.channel,
    message: body.message === undefined ? '' : text(body.message, 'Mensaje', 1000, 1) };
}
function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}
function supplierLinks(row, message, subject) {
  const phone = phoneDigits(row.supplier_phone);
  return {
    whatsapp: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null,
    email: row.supplier_email
      ? `mailto:${encodeURIComponent(row.supplier_email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
      : null,
  };
}
async function assertSupplier(conn, supplierId) {
  if (supplierId && !await one(conn, 'SELECT id FROM suppliers WHERE id=?', [supplierId])) {
    fail(400, 'El proveedor seleccionado no existe.');
  }
}
function shelfBody(body) {
  object(body, ['name', 'sensorId', 'location', 'productId', 'capacity', 'minStock'], ['name', 'sensorId', 'location', 'productId', 'capacity', 'minStock']);
  const result = { name: text(body.name, 'Nombre'), sensorId: text(body.sensorId, 'Identificador del sensor', 100),
    location: text(body.location, 'Ubicación', 200), productId: text(body.productId, 'Producto', 100),
    capacity: number(body.capacity, 'Capacidad', 1, 1000000, true), minStock: number(body.minStock, 'Stock mínimo', 0, 1000000, true) };
  if (result.minStock > result.capacity) fail(400, 'El stock mínimo no puede superar la capacidad.');
  return result;
}
function readingBody(body, simulated) {
  object(body, simulated ? ['weight', 'motion', 'scenario'] : ['weight', 'motion'], ['weight', 'motion']);
  number(body.weight, 'Peso en gramos', 0);
  if (typeof body.motion !== 'boolean') fail(400, 'motion debe ser true o false.');
  if (body.scenario !== undefined && !['normal', 'low', 'empty', 'unknown', 'outside-hours'].includes(body.scenario)) {
    fail(400, 'El escenario de demostración no es válido.');
  }
  return body;
}
function settingsBody(body) {
  object(body, Object.keys(defaultSettings));
  if (Object.keys(body).length === 0) fail(400, 'Incluye al menos un campo para actualizar.');
  const lengths = { companyName: 120, headline: 250, subtitle: 1000, mission: 3000, vision: 3000,
    primaryColor: 7, logoUrl: 500000, contactEmail: 254, contactPhone: 60, address: 500,
    workStart: 5, workEnd: 5, timezone: 100 };
  const result = {};
  for (const [key, value] of Object.entries(body)) {
    result[key] = text(value, key, lengths[key], ['logoUrl', 'contactPhone', 'address', 'subtitle', 'mission', 'vision'].includes(key) ? 0 : 1);
    if (key === 'primaryColor' && !/^#[0-9a-fA-F]{6}$/.test(result[key])) fail(400, 'El color debe tener formato #RRGGBB.');
    if (key === 'contactEmail') result[key] = email(value);
    if (['workStart', 'workEnd'].includes(key) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(result[key])) fail(400, 'El horario debe tener formato HH:mm.');
    if (key === 'timezone') {
      try { new Intl.DateTimeFormat('es', { timeZone: result[key] }); }
      catch { fail(400, 'La zona horaria no es válida.'); }
    }
    if (key === 'logoUrl' && result[key]) {
      const rasterData = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(result[key]);
      let https = false;
      try {
        const url = new URL(result[key]);
        https = url.protocol === 'https:' && !url.username && !url.password;
      } catch { /* Only valid HTTPS URLs or inert raster data URLs are accepted. */ }
      if (!rasterData && !https) fail(400, 'El logo debe ser HTTPS o una imagen PNG, JPEG, WEBP o GIF en base64. SVG no está permitido.');
    }
  }
  return result;
}
function sessionToken(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  const raw = cookies.find(part => part.trim().startsWith(`${cookieName}=`));
  if (!raw) return null;
  const value = raw.trim().slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
async function findSession(req) {
  const token = sessionToken(req);
  if (!token) return null;
  return one(db, `SELECT u.*,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`, [tokenHash(token), new Date().toISOString()]);
}
async function authenticated(req, res, next) {
  req.user = await findSession(req);
  if (!req.user) fail(401, 'Inicia sesión para continuar.');
  next();
}
function permit(...allowed) {
  return (req, res, next) => {
    if (!allowed.includes(req.user.role)) fail(403, 'No tienes permisos para esta operación.');
    next();
  };
}
const editors = permit('admin', 'operator');
const admins = permit('admin');
function cookieOptions(req) {
  return { httpOnly: true, sameSite: 'lax', secure: req.secure || process.env.NODE_ENV === 'production', path: '/' };
}
function broadcast(type) {
  for (const connection of connections) {
    if (Date.parse(connection.expiresAt) <= Date.now()) connection.res.end();
    else if (!connection.res.write(`data: ${JSON.stringify({ type })}\n\n`)) connection.res.end();
  }
}
function inventoryChanged() { broadcast('inventory'); broadcast('alerts'); }

let initPromise;
export function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await initializeDatabase();
      dummyPasswordHash = await hashPassword(randomBytes(32).toString('hex'));
    })();
  }
  return initPromise;
}

app.use('/api', async (req, res, next) => {
  await ensureInitialized();
  next();
});

app.get('/api/health', async (req, res) => {
  await execute(db, 'SELECT 1');
  res.json({ status: 'ok', database: databaseKind, demoMode });
});
app.get('/api/public', async (req, res) => res.json({ settings: await getSettings() }));
app.get('/api/auth/me', async (req, res) => {
  const user = await findSession(req);
  res.json({ user: user ? publicUser(user) : null, demoAvailable: demoMode });
});
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Demasiados intentos de inicio de sesión. Intenta más tarde.' }) });
const aiLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Demasiadas consultas a la IA. Espera unos minutos.' }) });
let dummyPasswordHash;
app.post('/api/auth/login', loginLimit, async (req, res) => {
  object(req.body, ['email', 'password'], ['email', 'password']);
  const loginEmail = email(req.body.email);
  if (typeof req.body.password !== 'string' || !req.body.password.length || req.body.password.length > 256) fail(400, 'La contraseña no es válida.');
  const row = await one(db, 'SELECT * FROM users WHERE email=?', [loginEmail]);
  const valid = await verifyPassword(req.body.password, row?.password_hash || dummyPasswordHash);
  if (!row || !valid) fail(401, 'Correo o contraseña incorrectos.');
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  await writeTransaction(async conn => {
    await execute(conn, 'DELETE FROM sessions WHERE expires_at<=?', [now.toISOString()]);
    const previous = sessionToken(req);
    if (previous) await execute(conn, 'DELETE FROM sessions WHERE token_hash=?', [tokenHash(previous)]);
    await execute(conn, 'INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)',
      [tokenHash(token), row.id, new Date(now.getTime() + SESSION_MS).toISOString(), now.toISOString()]);
  });
  res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: SESSION_MS });
  res.json({ user: publicUser(row) });
});
app.post('/api/auth/logout', async (req, res) => {
  const token = sessionToken(req);
  if (token) {
    await writeTransaction(conn => execute(conn, 'DELETE FROM sessions WHERE token_hash=?', [tokenHash(token)]));
    for (const connection of connections) if (connection.tokenHash === tokenHash(token)) connection.res.end();
  }
  res.clearCookie(cookieName, cookieOptions(req));
  res.json({ ok: true });
});
app.post('/api/sensors/:sensorId/reading', async (req, res) => {
  const secret = process.env.SENSOR_API_KEY;
  const provided = req.get('X-Sensor-Key');
  if (!secret || !provided || !timingSafeEqual(Buffer.from(tokenHash(secret), 'hex'), Buffer.from(tokenHash(provided), 'hex'))) {
    fail(401, 'La clave del sensor no es válida o la ingesta está deshabilitada.');
  }
  const body = readingBody(req.body, false);
  const row = await one(db, 'SELECT id FROM shelves WHERE sensor_id=?', [req.params.sensorId]);
  if (!row) fail(404, 'Sensor no registrado.');
  const shelf = await recordReading(row.id, body, false);
  inventoryChanged();
  res.json({ shelf });
});
app.use('/api', authenticated);
app.get('/api/settings', async (req, res) => res.json({ settings: await getSettings() }));
app.put('/api/settings', admins, async (req, res) => {
  const settings = settingsBody(req.body);
  const updated = await writeTransaction(async conn => {
    for (const [key, value] of Object.entries(settings)) {
      await execute(conn, 'INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, JSON.stringify(value)]);
    }
    return getSettings(conn);
  });
  broadcast('settings');
  res.json({ settings: updated });
});
app.get('/api/products', async (req, res) => {
  res.json({ products: await getProducts() });
});
app.post('/api/products', editors, async (req, res) => {
  const body = productBody(req.body), id = randomUUID();
  const product = await writeTransaction(async conn => {
    await assertSupplier(conn, body.supplierId);
    await execute(conn, 'INSERT INTO products (id,name,sku,category,unit_weight,description,supplier_id) VALUES (?,?,?,?,?,?,?)',
      [id, body.name, body.sku, body.category, body.unitWeight, body.description, body.supplierId ?? null]);
    return productRow(conn, id);
  });
  inventoryChanged();
  res.status(201).json({ product: productJSON(product) });
});
app.put('/api/products/:id', editors, async (req, res) => {
  const body = productBody(req.body);
  const product = await writeTransaction(async conn => {
    const old = await productRow(conn, req.params.id);
    await assertSupplier(conn, body.supplierId);
    if (Number(old.unit_weight) !== body.unitWeight && await one(conn, 'SELECT id FROM shelves WHERE product_id=? AND (quantity>0 OR anomaly=1)', [req.params.id])) {
      fail(409, 'No puedes cambiar el peso unitario mientras una repisa asignada tenga stock o una lectura desconocida.');
    }
    await execute(conn, 'UPDATE products SET name=?,sku=?,category=?,unit_weight=?,description=? WHERE id=?',
      [body.name, body.sku, body.category, body.unitWeight, body.description, req.params.id]);
    if (body.supplierId !== undefined) {
      await execute(conn, 'UPDATE products SET supplier_id=? WHERE id=?', [body.supplierId, req.params.id]);
    }
    return productRow(conn, req.params.id);
  });
  inventoryChanged();
  res.json({ product: productJSON(product) });
});
app.delete('/api/products/:id', editors, async (req, res) => {
  await writeTransaction(async conn => {
    if (!await one(conn, 'SELECT id FROM products WHERE id=?', [req.params.id])) fail(404, 'Producto no encontrado.');
    if (await one(conn, 'SELECT id FROM shelves WHERE product_id=?', [req.params.id])) fail(409, 'El producto está asignado a una repisa.');
    await execute(conn, 'DELETE FROM products WHERE id=?', [req.params.id]);
  });
  inventoryChanged();
  res.json({ ok: true });
});
app.get('/api/suppliers', async (req, res) => {
  res.json({ suppliers: await getSuppliers() });
});
app.post('/api/suppliers', editors, async (req, res) => {
  const body = supplierBody(req.body), id = randomUUID();
  const supplier = await writeTransaction(async conn => {
    await execute(conn, `INSERT INTO suppliers (id,name,contact_name,email,phone,notes,created_at)
      VALUES (?,?,?,?,?,?,?)`,
    [id, body.name, body.contactName, body.email, body.phone, body.notes, new Date().toISOString()]);
    return supplierRow(conn, id);
  });
  broadcast('suppliers');
  res.status(201).json({ supplier });
});
app.put('/api/suppliers/:id', editors, async (req, res) => {
  const body = supplierBody(req.body);
  const supplier = await writeTransaction(async conn => {
    if (!await one(conn, 'SELECT id FROM suppliers WHERE id=?', [req.params.id])) fail(404, 'Proveedor no encontrado.');
    await execute(conn, 'UPDATE suppliers SET name=?,contact_name=?,email=?,phone=?,notes=? WHERE id=?',
      [body.name, body.contactName, body.email, body.phone, body.notes, req.params.id]);
    return supplierRow(conn, req.params.id);
  });
  broadcast('suppliers');
  res.json({ supplier });
});
app.delete('/api/suppliers/:id', editors, async (req, res) => {
  await writeTransaction(async conn => {
    if (!await one(conn, 'SELECT id FROM suppliers WHERE id=?', [req.params.id])) fail(404, 'Proveedor no encontrado.');
    await execute(conn, 'UPDATE products SET supplier_id=NULL WHERE supplier_id=?', [req.params.id]);
    await execute(conn, 'DELETE FROM suppliers WHERE id=?', [req.params.id]);
  });
  broadcast('suppliers');
  inventoryChanged();
  res.json({ ok: true });
});
app.get('/api/supplier-messages', async (req, res) => {
  res.json({ messages: await getSupplierMessages() });
});
app.get('/api/shelves', async (req, res) => res.json({ shelves: await getShelves() }));
app.post('/api/shelves', editors, async (req, res) => {
  const body = shelfBody(req.body), id = randomUUID();
  const shelf = await writeTransaction(async conn => {
    if (!await one(conn, 'SELECT id FROM products WHERE id=?', [body.productId])) fail(400, 'El producto seleccionado no existe.');
    await execute(conn, 'INSERT INTO shelves (id,name,sensor_id,location,product_id,capacity,min_stock) VALUES (?,?,?,?,?,?,?)',
      [id, body.name, body.sensorId, body.location, body.productId, body.capacity, body.minStock]);
    return shelfJSON(await shelfRow(conn, id));
  });
  inventoryChanged();
  res.status(201).json({ shelf });
});
app.put('/api/shelves/:id', editors, async (req, res) => {
  const body = shelfBody(req.body);
  const shelf = await writeTransaction(async conn => {
    const old = await shelfRow(conn, req.params.id);
    if (!await one(conn, 'SELECT id FROM products WHERE id=?', [body.productId])) fail(400, 'El producto seleccionado no existe.');
    if (old.product_id !== body.productId && (Number(old.quantity) > 0 || old.anomaly)) fail(409, 'Vacía y verifica la repisa antes de cambiar su producto.');
    if (body.capacity < Number(old.quantity)) fail(400, 'La capacidad no puede ser menor que el stock confiable actual.');
    if (old.sensor_id !== body.sensorId && old.last_reading) fail(409, 'Una repisa con lecturas no puede cambiar de sensor; crea una repisa para el nuevo sensor.');
    await execute(conn, 'UPDATE shelves SET name=?,sensor_id=?,location=?,product_id=?,capacity=?,min_stock=? WHERE id=?',
      [body.name, body.sensorId, body.location, body.productId, body.capacity, body.minStock, req.params.id]);
    const row = await shelfRow(conn, req.params.id);
    await syncStockAlerts(conn, row, demoMode);
    return shelfJSON(row);
  });
  inventoryChanged();
  res.json({ shelf });
});
app.delete('/api/shelves/:id', editors, async (req, res) => {
  await writeTransaction(async conn => {
    await shelfRow(conn, req.params.id);
    await execute(conn, 'UPDATE alerts SET resolved_at=? WHERE shelf_id=? AND resolved_at IS NULL', [new Date().toISOString(), req.params.id]);
    await execute(conn, 'DELETE FROM shelves WHERE id=?', [req.params.id]);
  });
  inventoryChanged();
  res.json({ ok: true });
});
app.post('/api/shelves/:id/reading', editors, async (req, res) => {
  if (!demoMode) fail(403, 'Las lecturas manuales solo están disponibles en demo. Usa la ingesta autenticada del sensor.');
  const shelf = await recordReading(req.params.id, readingBody(req.body, true), true);
  inventoryChanged();
  res.json({ shelf });
});
app.post('/api/shelves/:id/tare', editors, async (req, res) => {
  object(req.body ?? {}, []);
  const shelf = await transformShelf(req.params.id, 'tare', {}, req.user.id);
  inventoryChanged();
  res.json({ shelf });
});
app.post('/api/shelves/:id/calibrate', editors, async (req, res) => {
  object(req.body, ['knownWeight'], ['knownWeight']);
  number(req.body.knownWeight, 'Peso conocido', 0.001);
  const shelf = await transformShelf(req.params.id, 'calibrate', req.body, req.user.id);
  inventoryChanged();
  res.json({ shelf });
});
app.post('/api/shelves/:id/supplier-message', editors, async (req, res) => {
  const body = supplierMessageBody(req.body);
  const shelf = await shelfRow(db, req.params.id);
  if (!shelf.supplier_id) fail(409, 'Esta repisa no tiene un proveedor asignado.');
  if (body.channel === 'whatsapp' && !phoneDigits(shelf.supplier_phone)) {
    fail(400, 'El proveedor no tiene un teléfono registrado.');
  }
  if (body.channel === 'email' && !shelf.supplier_email) {
    fail(400, 'El proveedor no tiene un correo registrado.');
  }
  const settings = await getSettings();
  const greeting = shelf.supplier_contact_name || shelf.supplier_name;
  const quantity = Number(shelf.quantity), minStock = Number(shelf.min_stock);
  const summary = quantity === 0
    ? `se agotó (0 unidades) y el mínimo es ${minStock}`
    : `está en ${quantity} unidades, por debajo del mínimo de ${minStock}`;
  const message = body.message || `Hola ${greeting}, te escribimos de ${settings.companyName}. `
    + `El producto ${shelf.product_name} (SKU ${shelf.sku}) ${summary} en ${shelf.name}. `
    + '¿Podrías confirmarnos disponibilidad y tiempo de reposición? Gracias.';
  const subject = `Reposición de ${shelf.product_name}`;
  const now = new Date().toISOString();
  const created = await writeTransaction(async conn => {
    const id = randomUUID();
    await execute(conn, `INSERT INTO supplier_messages
      (id,supplier_id,supplier_name,product_id,product_name,shelf_id,shelf_name,channel,message,created_at,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [id, shelf.supplier_id, shelf.supplier_name, shelf.product_id, shelf.product_name,
      shelf.id, shelf.name, body.channel, message, now, req.user.id]);
    return supplierMessageJSON({
      id, supplier_id: shelf.supplier_id, supplier_name: shelf.supplier_name,
      product_id: shelf.product_id, product_name: shelf.product_name,
      shelf_id: shelf.id, shelf_name: shelf.name, channel: body.channel, message,
      created_at: now, created_by_name: req.user.name,
    });
  });
  broadcast('messages');
  res.status(201).json({
    message: created,
    links: supplierLinks(shelf, message, subject),
    supplier: { id: shelf.supplier_id, name: shelf.supplier_name,
      contactName: shelf.supplier_contact_name, email: shelf.supplier_email, phone: shelf.supplier_phone },
  });
});
app.get('/api/movements', async (req, res) => res.json({ movements: await getMovements() }));
app.get('/api/alerts', async (req, res) => res.json({ alerts: await getAlerts() }));
app.put('/api/alerts/:id/read', editors, async (req, res) => {
  await writeTransaction(async conn => {
    if (!await one(conn, 'SELECT id FROM alerts WHERE id=?', [req.params.id])) fail(404, 'Alerta no encontrada.');
    await execute(conn, 'UPDATE alerts SET is_read=1 WHERE id=?', [req.params.id]);
  });
  broadcast('alerts');
  res.json({ ok: true });
});
app.post('/api/alerts/read-all', editors, async (req, res) => {
  object(req.body ?? {}, []);
  await writeTransaction(conn => execute(conn, 'UPDATE alerts SET is_read=1'));
  broadcast('alerts');
  res.json({ ok: true });
});
app.post('/api/ai/chat', aiLimit, async (req, res) => {
  object(req.body, ['question', 'context'], ['question']);
  const question = text(req.body.question, 'Pregunta', 2000);
  const context = req.body.context == null ? '' : text(req.body.context, 'Contexto', 12000, 0);
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'La IA no está configurada en el servidor.' });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  let upstream;
  try {
    upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        temperature: 0.2,
        max_tokens: 900,
        messages: [
          { role: 'system', content: `Eres Stockia IA, el asistente experto en inventarios de la app Stockia.
DATOS REALES DE LA APP:
${context || 'Sin datos disponibles en este momento.'}

INSTRUCCIONES:
- Responde siempre en español, de forma breve, directa y útil.
- Usa únicamente los datos anteriores; si no alcanzan, dilo con claridad.
- Si preguntan cuántas veces se habló con un proveedor, cuenta los mensajes del historial.
- Si piden un reporte, resume stock bajo, alertas recientes y acciones sugeridas.` },
          { role: 'user', content: question },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') fail(504, 'La IA tardó demasiado en responder. Intenta de nuevo.');
    fail(502, 'No se pudo conectar con el servicio de IA.');
  } finally {
    clearTimeout(timeout);
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    if (upstream.status === 404) {
      console.error('IA: el modelo configurado no existe:', process.env.GROQ_MODEL || 'openai/gpt-oss-120b');
      fail(503, 'El modelo de IA no está disponible. Contacta al administrador.');
    }
    if (upstream.status === 401 || upstream.status === 403) {
      console.error('IA: credenciales de Groq rechazadas.');
      fail(503, 'La IA no está disponible en este momento.');
    }
    if (upstream.status === 429) fail(429, 'La IA está recibiendo muchas consultas. Intenta en unos segundos.');
    console.error('IA: error de Groq', upstream.status, data?.error?.code || '');
    fail(502, 'La IA no pudo procesar la consulta.');
  }
  const answer = data?.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) fail(502, 'La IA devolvió una respuesta vacía.');
  res.json({ answer: answer.trim() });
});
app.get('/api/users', admins, async (req, res) => {
  res.json({ users: (await execute(db, 'SELECT id,name,email,role FROM users ORDER BY name COLLATE NOCASE')).rows.map(publicUser) });
});
app.post('/api/users', admins, async (req, res) => {
  object(req.body, ['name', 'email', 'password', 'role'], ['name', 'email', 'password', 'role']);
  const name = text(req.body.name, 'Nombre'), userEmail = email(req.body.email), userRole = role(req.body.role);
  const passwordHash = await hashPassword(password(req.body.password)), id = randomUUID();
  const user = await writeTransaction(async conn => {
    await execute(conn, 'INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
      [id, name, userEmail, passwordHash, userRole, new Date().toISOString()]);
    return publicUser(await one(conn, 'SELECT * FROM users WHERE id=?', [id]));
  });
  res.status(201).json({ user });
});
app.put('/api/users/:id', admins, async (req, res) => {
  object(req.body, ['role'], ['role']);
  const userRole = role(req.body.role);
  const user = await writeTransaction(async conn => {
    const old = await one(conn, 'SELECT * FROM users WHERE id=?', [req.params.id]);
    if (!old) fail(404, 'Usuario no encontrado.');
    if (old.role === 'admin' && userRole !== 'admin' && Number((await one(conn, "SELECT COUNT(*) AS count FROM users WHERE role='admin'")).count) <= 1) {
      fail(409, 'Debe quedar al menos un administrador.');
    }
    await execute(conn, 'UPDATE users SET role=? WHERE id=?', [userRole, req.params.id]);
    return publicUser(await one(conn, 'SELECT * FROM users WHERE id=?', [req.params.id]));
  });
  res.json({ user });
});
app.get('/api/dashboard', async (req, res) => {
  const shelves = await getShelves();
  const products = Number((await one(db, 'SELECT COUNT(*) AS count FROM products')).count);
  const settings = await getSettings();
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: settings.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const dayKey = date => formatter.format(date);
  const todayParts = formatter.formatToParts(new Date());
  const part = key => todayParts.find(p => p.type === key).value;
  const localToday = new Date(`${part('year')}-${part('month')}-${part('day')}T12:00:00Z`);
  const days = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(localToday);
    date.setUTCDate(date.getUTCDate() - offset);
    days.push({ key: dayKey(date), label: new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(date), inbound: 0, outbound: 0 });
  }
  // Fetch all seven-day movements, not merely the 500-entry history page.
  const since = new Date(Date.now() - 8 * 86400000).toISOString();
  const movements = (await execute(db, 'SELECT * FROM movements WHERE created_at>=? ORDER BY created_at DESC', [since])).rows.map(movementJSON);
  for (const movement of movements) {
    const bucket = days.find(day => day.key === dayKey(new Date(movement.createdAt)));
    if (bucket) bucket[movement.type === 'in' ? 'inbound' : 'outbound'] += movement.quantity;
  }
  const colors = { Alimentos: '#0d6b56', Bebidas: '#e9b44c', Limpieza: '#6b8fbc' };
  const categories = new Map(Object.keys(colors).map(name => [name, 0]));
  for (const shelf of shelves) categories.set(shelf.category, (categories.get(shelf.category) || 0) + shelf.quantity);
  res.json({ stats: { totalUnits: shelves.reduce((sum, shelf) => sum + shelf.quantity, 0),
    lowStockShelves: shelves.filter(shelf => shelf.quantity < shelf.minStock).length,
    activeSensors: shelves.filter(shelf => shelf.online).length, totalShelves: shelves.length,
    totalProducts: products, systemOnline: shelves.some(shelf => shelf.online) },
    trend: days.map(({ key, ...day }) => day),
    distribution: [...categories].map(([name, value]) => ({ name, value, color: colors[name] || '#8b7caa' })),
    recentMovements: await getMovements(db, 8), alerts: await getAlerts(db, 8), shelves });
});
app.get('/api/events', (req, res) => {
  res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const connection = { res, tokenHash: tokenHash(sessionToken(req)), expiresAt: req.user.expires_at };
  connections.add(connection);
  res.write(`data: ${JSON.stringify({ type: 'inventory' })}\n\n`);
  let checking = false;
  const heartbeat = setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      if (!await findSession(req)) res.end();
      else if (!res.write(': heartbeat\n\n')) res.end();
    } catch { res.end(); }
    finally { checking = false; }
  }, 20000);
  heartbeat.unref();
  res.on('close', () => { clearInterval(heartbeat); connections.delete(connection); });
});
app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta API no encontrada.' }));
const dist = path.join(root, 'dist');
const appDist = path.join(dist, 'app');
if (existsSync(path.join(appDist, 'index.html'))) {
  app.use('/app', express.static(appDist));
  app.get('/app/{*path}', (req, res) => res.sendFile(path.join(appDist, 'index.html')));
}
if (existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist));
  app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = error.message;
  const detail = `${error.code || ''} ${error.message || ''}`;
  if (/SQLITE_CONSTRAINT|UNIQUE constraint|FOREIGN KEY constraint/i.test(detail)) {
    status = 409;
    message = 'El correo, SKU o sensor ya existe, o el registro tiene relaciones que impiden esta operación.';
  } else if (error.type === 'entity.parse.failed') { status = 400; message = 'El JSON no es válido.'; }
  else if (error.type === 'entity.too.large') { status = 413; message = 'La solicitud es demasiado grande.'; }
  if (status >= 500) { console.error('Error interno de API:', error.code || error.name); message = 'No se pudo completar la operación. Intenta nuevamente.'; }
  res.status(status).json({ error: message });
});

export default app;

if (!process.env.VERCEL) {
  try {
    await ensureInitialized();
    const port = Number(process.env.PORT || 3001);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT debe ser un puerto válido.');
    const server = app.listen(port, () => {
      console.log(`Stockia API en puerto ${server.address().port} · ${databaseKind} · ${demoMode ? 'DEMO: inventario simulado' : 'modo real'}`);
    });
    server.on('error', error => { console.error('No se pudo iniciar el servidor:', error.code); db.close(); process.exitCode = 1; });
    let stopping = false;
    const shutdown = () => {
      if (stopping) return;
      stopping = true;
      for (const { res } of connections) res.end();
      server.close(() => { db.close(); process.exit(0); });
      server.closeIdleConnections();
      setTimeout(() => { db.close(); process.exit(0); }, 5000).unref();
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (error) {
    console.error('No se pudo iniciar Stockia:', error.message);
    db?.close();
    process.exitCode = 1;
  }
}
