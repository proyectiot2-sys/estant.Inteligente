import { createClient } from '@libsql/client';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
export let db;
export let demoMode = false;
export let databaseKind = 'sqlite';
let writeQueue = Promise.resolve();
export const SESSION_MS = 8 * 60 * 60 * 1000;
export const defaultSettings = {
  companyName: 'Stockia', headline: 'Tu inventario, bajo control.',
  subtitle: 'Monitorea tus repisas y conoce cada movimiento en tiempo real.',
  mission: 'Simplificar el control del inventario con tecnología confiable.',
  vision: 'Impulsar negocios organizados, eficientes y conectados.',
  primaryColor: '#0d6b56', logoUrl: '', contactEmail: 'hola@stockia.com',
  contactPhone: '+51 987 654 321', address: 'Lima, Perú',
  workStart: '08:00', workEnd: '20:00', timezone: 'America/Lima',
};
export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  const [algorithm, salt, hex] = String(stored).split(':');
  if (algorithm !== 'scrypt' || !salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = await scrypt(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
export function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}
export async function writeTransaction(callback) {
  const run = async () => {
    const tx = await db.transaction('write');
    try {
      const result = await callback(tx);
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback().catch(() => {});
      throw error;
    } finally {
      tx.close();
    }
  };
  const result = writeQueue.then(run, run);
  writeQueue = result.catch(() => {});
  return result;
}
export async function execute(conn, sql, args = []) {
  return conn.execute({ sql, args });
}
export async function one(conn, sql, args = []) {
  return (await execute(conn, sql, args)).rows[0];
}
export async function getSettings(conn = db) {
  const rows = (await execute(conn, 'SELECT key, value FROM settings')).rows;
  const settings = { ...defaultSettings };
  for (const row of rows) if (Object.hasOwn(defaultSettings, row.key)) settings[row.key] = JSON.parse(row.value);
  return { ...settings, demoMode };
}
function supplierRef(row) {
  if (!row.supplier_id) return null;
  return {
    id: row.supplier_id,
    name: row.supplier_name,
    contactName: row.supplier_contact_name || '',
    email: row.supplier_email || '',
    phone: row.supplier_phone || '',
  };
}
export function supplierJSON(row) {
  return {
    id: row.id,
    name: row.name,
    contactName: row.contact_name || '',
    email: row.email || '',
    phone: row.phone || '',
    notes: row.notes || '',
    productCount: Number(row.product_count || 0),
    createdAt: row.created_at,
  };
}
export function supplierMessageJSON(row) {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    productId: row.product_id,
    productName: row.product_name,
    shelfId: row.shelf_id,
    shelfName: row.shelf_name,
    channel: row.channel,
    message: row.message,
    createdAt: row.created_at,
    createdByName: row.created_by_name || '',
  };
}
export function productJSON(row) {
  return { id: row.id, name: row.name, sku: row.sku, category: row.category,
    unitWeight: Number(row.unit_weight), description: row.description,
    supplierId: row.supplier_id || null, supplier: supplierRef(row) };
}
const productSelect = `SELECT p.*, sup.name AS supplier_name, sup.contact_name AS supplier_contact_name,
  sup.email AS supplier_email, sup.phone AS supplier_phone
  FROM products p LEFT JOIN suppliers sup ON sup.id = p.supplier_id`;
export async function getProducts(conn = db) {
  return (await execute(conn, `${productSelect} ORDER BY p.name COLLATE NOCASE`)).rows.map(productJSON);
}
export async function productRow(conn, id) {
  const row = await one(conn, `${productSelect} WHERE p.id = ?`, [id]);
  if (!row) fail(404, 'Producto no encontrado.');
  return row;
}
const shelfSelect = `SELECT s.*, p.name AS product_name, p.sku, p.category, p.unit_weight,
  p.supplier_id, sup.name AS supplier_name, sup.contact_name AS supplier_contact_name,
  sup.email AS supplier_email, sup.phone AS supplier_phone
  FROM shelves s JOIN products p ON p.id = s.product_id
  LEFT JOIN suppliers sup ON sup.id = p.supplier_id`;
export async function shelfRow(conn, id) {
  const row = await one(conn, `${shelfSelect} WHERE s.id = ?`, [id]);
  if (!row) fail(404, 'Repisa no encontrada.');
  return row;
}
export function shelfJSON(row) {
  const quantity = Number(row.quantity);
  const status = row.anomaly ? 'anomaly' : quantity === 0 ? 'empty' : quantity < Number(row.min_stock) ? 'low' : 'ok';
  return {
    id: row.id, name: row.name, sensorId: row.sensor_id, location: row.location,
    productId: row.product_id, productName: row.product_name, sku: row.sku, category: row.category,
    unitWeight: Number(row.unit_weight), minStock: Number(row.min_stock), capacity: Number(row.capacity),
    weight: Number(row.weight), quantity, status, lastReading: row.last_reading,
    lastRawWeight: row.last_raw === null ? null : Number(row.last_raw),
    online: Boolean(row.last_reading && Date.now() - Date.parse(row.last_reading) < 5 * 60 * 1000),
    tare: Number(row.tare), calibration: Number(row.calibration),
    supplier: supplierRef(row),
  };
}
export async function getSuppliers(conn = db) {
  const rows = (await execute(conn, `SELECT sup.*,
    (SELECT COUNT(*) FROM products p WHERE p.supplier_id = sup.id) AS product_count
    FROM suppliers sup ORDER BY sup.name COLLATE NOCASE`)).rows;
  return rows.map(supplierJSON);
}
export async function supplierRow(conn, id) {
  const row = await one(conn, `SELECT sup.*,
    (SELECT COUNT(*) FROM products p WHERE p.supplier_id = sup.id) AS product_count
    FROM suppliers sup WHERE sup.id = ?`, [id]);
  if (!row) fail(404, 'Proveedor no encontrado.');
  return supplierJSON(row);
}
export async function getSupplierMessages(conn = db, limit = 200) {
  const rows = (await execute(conn, `SELECT m.*, u.name AS created_by_name
    FROM supplier_messages m LEFT JOIN users u ON u.id = m.created_by
    ORDER BY m.created_at DESC, m.rowid DESC LIMIT ?`, [limit])).rows;
  return rows.map(supplierMessageJSON);
}
export async function getShelves(conn = db) {
  return (await execute(conn, `${shelfSelect} ORDER BY s.name COLLATE NOCASE`)).rows.map(shelfJSON);
}
export function movementJSON(row) {
  return { id: row.id, shelfName: row.shelf_name, productName: row.product_name, type: row.type,
    quantity: Number(row.quantity), beforeWeight: Number(row.before_weight), afterWeight: Number(row.after_weight),
    motion: Boolean(row.motion), createdAt: row.created_at, simulated: Boolean(row.simulated) };
}
export function alertJSON(row) {
  return { id: row.id, type: row.type, severity: row.severity, title: row.title, message: row.message,
    shelfName: row.shelf_name, productName: row.product_name, createdAt: row.created_at,
    read: Boolean(row.is_read), simulated: Boolean(row.simulated) };
}
export async function getMovements(conn = db, limit = 500) {
  return (await execute(conn, 'SELECT * FROM movements ORDER BY created_at DESC, rowid DESC LIMIT ?', [limit])).rows.map(movementJSON);
}
export async function getAlerts(conn = db, limit = 500) {
  return (await execute(conn, 'SELECT * FROM alerts ORDER BY created_at DESC, rowid DESC LIMIT ?', [limit])).rows.map(alertJSON);
}
export function inWorkingHours(settings, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: settings.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const time = Number(parts.find(p => p.type === 'hour').value) * 60 + Number(parts.find(p => p.type === 'minute').value);
  const minutes = text => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
  const start = minutes(settings.workStart), end = minutes(settings.workEnd);
  if (start === end) return true; // Equal endpoints mean a 24-hour workday.
  return start < end ? time >= start && time < end : time >= start || time < end;
}
export function interpretWeight(row, rawWeight, forceUnknown = false) {
  const effective = (rawWeight - Number(row.tare)) * Number(row.calibration);
  const unitWeight = Number(row.unit_weight);
  const tolerance = Math.max(10, unitWeight * 0.12);
  const quantity = Math.max(0, Math.round(effective / unitWeight));
  // Never promote residual, negative or over-capacity readings to trustworthy stock.
  const unknown = forceUnknown || effective < -tolerance || quantity > Number(row.capacity)
    || Math.abs(effective - quantity * unitWeight) > tolerance;
  return { weight: Math.max(0, effective), quantity, unknown };
}
async function conditionAlert(conn, row, type, active, simulated, now) {
  if (!active) {
    await execute(conn, 'UPDATE alerts SET resolved_at = ? WHERE shelf_id = ? AND type = ? AND resolved_at IS NULL', [now, row.id, type]);
    return;
  }
  const descriptions = {
    low_stock: ['warning', 'Stock bajo', `La repisa ${row.name} tiene ${row.quantity} unidades; el mínimo es ${row.min_stock}.`],
    empty: ['critical', 'Repisa vacía', `No quedan unidades de ${row.product_name} en ${row.name}.`],
    unknown_weight: ['critical', 'Peso no reconocido', `La lectura de ${row.name} no corresponde a unidades válidas o supera su capacidad. Se conserva la última cantidad confiable.`],
    out_of_hours: ['warning', 'Movimiento fuera de horario', `Se detectó actividad en ${row.name} fuera del horario laboral${simulated ? ' (simulación demo)' : ''}.`],
  };
  const [severity, title, message] = descriptions[type];
  await execute(conn, `INSERT INTO alerts
    (id,shelf_id,shelf_name,product_name,type,severity,title,message,created_at,simulated)
    SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS
    (SELECT 1 FROM alerts WHERE shelf_id = ? AND type = ? AND resolved_at IS NULL)`,
  [randomUUID(), row.id, row.name, row.product_name, type, severity, title, message, now, Number(simulated), row.id, type]);
}
export async function syncStockAlerts(conn, row, simulated, now = new Date().toISOString()) {
  if (!row.last_reading) return;
  await conditionAlert(conn, row, 'empty', Number(row.quantity) === 0, simulated, now);
  await conditionAlert(conn, row, 'low_stock', Number(row.quantity) > 0 && Number(row.quantity) < Number(row.min_stock), simulated, now);
}
export async function recordReading(id, { weight, motion, scenario = 'normal' }, simulated) {
  return writeTransaction(async conn => {
    const row = await shelfRow(conn, id);
    const now = new Date().toISOString();
    const reading = interpretWeight(row, weight, simulated && scenario === 'unknown');
    await execute(conn, `INSERT INTO readings (id,shelf_id,sensor_id,raw_weight,effective_weight,motion,unknown,created_at,simulated)
      VALUES (?,?,?,?,?,?,?,?,?)`, [randomUUID(), id, row.sensor_id, weight, reading.weight, Number(motion), Number(reading.unknown), now, Number(simulated)]);
    const beforeQuantity = Number(row.quantity);
    const quantity = reading.unknown ? beforeQuantity : reading.quantity;
    const delta = quantity - beforeQuantity;
    const changedRaw = row.last_raw !== null && Math.abs(weight - Number(row.last_raw)) > 0.001;
    await execute(conn, `UPDATE shelves SET weight=?, quantity=?, trustworthy_weight=?, last_raw=?, last_reading=?, anomaly=? WHERE id=?`,
      [reading.weight, quantity, reading.unknown ? Number(row.trustworthy_weight) : reading.weight, weight, now, Number(reading.unknown), id]);
    if (!reading.unknown && delta !== 0) {
      await execute(conn, `INSERT INTO movements
        (id,shelf_id,shelf_name,product_name,type,quantity,before_weight,after_weight,motion,created_at,simulated)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [randomUUID(), id, row.name, row.product_name, delta > 0 ? 'in' : 'out', Math.abs(delta), Number(row.trustworthy_weight), reading.weight, Number(motion), now, Number(simulated)]);
    }
    const updated = await shelfRow(conn, id);
    const settings = await getSettings(conn);
    const outside = (simulated && scenario === 'outside-hours') || (!inWorkingHours(settings) && (changedRaw || delta !== 0 || motion));
    await conditionAlert(conn, updated, 'unknown_weight', reading.unknown, simulated, now);
    // A quiet sample outside working hours does not resolve a still-active incident.
    if (outside || inWorkingHours(settings)) await conditionAlert(conn, updated, 'out_of_hours', outside, simulated, now);
    if (!reading.unknown) await syncStockAlerts(conn, updated, simulated, now);
    return shelfJSON(updated);
  });
}
export async function transformShelf(id, operation, values, actorId) {
  return writeTransaction(async conn => {
    const row = await shelfRow(conn, id);
    if (row.last_raw === null) fail(400, 'Se necesita una lectura del sensor antes de ajustar la repisa.');
    const readingAt = Date.parse(row.last_reading);
    if (!Number.isFinite(readingAt) || Date.now() - readingAt > 5 * 60 * 1000) {
      fail(409, 'El sensor no tiene una lectura reciente. Comprueba que esté conectado e inténtalo de nuevo.');
    }
    const now = new Date().toISOString();
    const latestRawWeight = Number(row.last_raw);
    let tare = Number(row.tare), calibration = Number(row.calibration);
    if (operation === 'tare') tare = latestRawWeight;
    else {
      if (latestRawWeight <= tare) fail(400, 'El peso de referencia debe superar la tara. Vacía y tara la repisa antes de calibrar.');
      calibration = values.knownWeight / (latestRawWeight - tare);
      if (!Number.isFinite(calibration) || calibration < 0.0001 || calibration > 10000) fail(400, 'El factor de calibración está fuera del rango permitido.');
    }
    const reading = interpretWeight({ ...row, tare, calibration }, Number(row.last_raw));
    await execute(conn, `UPDATE shelves SET tare=?,calibration=?,weight=?,quantity=?,trustworthy_weight=?,anomaly=? WHERE id=?`,
      [tare, calibration, reading.weight, reading.unknown ? Number(row.quantity) : reading.quantity,
        reading.unknown ? Number(row.trustworthy_weight) : reading.weight, Number(reading.unknown), id]);
    await execute(conn, 'INSERT INTO audits (id,user_id,shelf_id,action,details,created_at) VALUES (?,?,?,?,?,?)',
      [randomUUID(), actorId, id, operation, JSON.stringify({ ...values, latestRawWeight, tare, calibration }), now]);
    const updated = await shelfRow(conn, id);
    await conditionAlert(conn, updated, 'unknown_weight', reading.unknown, demoMode, now);
    if (!reading.unknown) await syncStockAlerts(conn, updated, demoMode, now);
    return shelfJSON(updated); // Backend transform, never a claimed hardware command or inventory movement.
  });
}

export async function initializeDatabase() {
  const defaultLocal = process.env.VERCEL ? 'file:/tmp/stockia.db' : 'file:./data/stockia.db';
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || defaultLocal;
  const local = url.startsWith('file:');
  databaseKind = local ? 'sqlite' : 'turso';
  // Real operation is the default. Demo data is only created when explicitly requested.
  demoMode = local && process.env.DEMO_MODE === 'true';
  if (local) {
    const filename = url.slice(5);
    if (filename !== ':memory:') await mkdir(path.dirname(path.resolve(filename)), { recursive: true });
  }
  db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined, intMode: 'number' });
  await execute(db, 'PRAGMA foreign_keys = ON');
  if (local) await execute(db, 'PRAGMA journal_mode = WAL');
  const schema = [
    `CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','operator','viewer')),created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suppliers (id TEXT PRIMARY KEY,name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',email TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY,name TEXT NOT NULL,sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
      category TEXT NOT NULL,unit_weight REAL NOT NULL CHECK(unit_weight > 0),description TEXT NOT NULL DEFAULT '',
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL)`,
    `CREATE TABLE IF NOT EXISTS shelves (id TEXT PRIMARY KEY,name TEXT NOT NULL,sensor_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
      location TEXT NOT NULL,product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      capacity INTEGER NOT NULL CHECK(capacity > 0),min_stock INTEGER NOT NULL CHECK(min_stock >= 0 AND min_stock <= capacity),
      weight REAL NOT NULL DEFAULT 0,quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
      trustworthy_weight REAL NOT NULL DEFAULT 0,last_raw REAL,last_reading TEXT,tare REAL NOT NULL DEFAULT 0,
      calibration REAL NOT NULL DEFAULT 1 CHECK(calibration > 0),anomaly INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS readings (id TEXT PRIMARY KEY,shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
      sensor_id TEXT NOT NULL,raw_weight REAL NOT NULL CHECK(raw_weight >= 0),effective_weight REAL NOT NULL,
      motion INTEGER NOT NULL,unknown INTEGER NOT NULL,created_at TEXT NOT NULL,simulated INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS movements (id TEXT PRIMARY KEY,shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
      shelf_name TEXT NOT NULL,product_name TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('in','out')),
      quantity INTEGER NOT NULL CHECK(quantity > 0),before_weight REAL NOT NULL,after_weight REAL NOT NULL,
      motion INTEGER NOT NULL,created_at TEXT NOT NULL,simulated INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS alerts (id TEXT PRIMARY KEY,shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
      shelf_name TEXT NOT NULL,product_name TEXT NOT NULL,type TEXT NOT NULL,severity TEXT NOT NULL,
      title TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL,is_read INTEGER NOT NULL DEFAULT 0,
      simulated INTEGER NOT NULL,resolved_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS supplier_messages (id TEXT PRIMARY KEY,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,supplier_name TEXT NOT NULL,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,product_name TEXT NOT NULL,
      shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,shelf_name TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('whatsapp','email','record')),message TEXT NOT NULL,
      created_at TEXT NOT NULL,created_by TEXT REFERENCES users(id) ON DELETE SET NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS alerts_active ON alerts(shelf_id,type) WHERE resolved_at IS NULL`,
    `CREATE INDEX IF NOT EXISTS movements_created ON movements(created_at)`,
    `CREATE INDEX IF NOT EXISTS readings_shelf_created ON readings(shelf_id,created_at)`,
    `CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at)`,
    `CREATE INDEX IF NOT EXISTS supplier_messages_created ON supplier_messages(created_at)`,
    `CREATE TABLE IF NOT EXISTS audits (id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL)`,
  ];
  await db.batch(schema, 'write');
  // Add the supplier relation to databases created before provider support existed.
  const productColumns = (await execute(db, 'PRAGMA table_info(products)')).rows;
  if (!productColumns.some(column => column.name === 'supplier_id')) {
    await execute(db, 'ALTER TABLE products ADD COLUMN supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL');
  }
  await execute(db, 'CREATE INDEX IF NOT EXISTS products_supplier ON products(supplier_id)');
  await writeTransaction(async conn => {
    const origin = await one(conn, "SELECT value FROM metadata WHERE key = 'dataset_origin'");
    if (!demoMode && origin?.value === 'demo') fail(500, 'Esta base contiene datos demo. Usa una base nueva para el modo real.');
    if (origin?.value === 'live') demoMode = false; // Never introduce demo users into an existing real database.
    const userCount = Number((await one(conn, 'SELECT COUNT(*) AS count FROM users')).count);
    const now = new Date().toISOString();
    for (const [key, value] of Object.entries(defaultSettings)) {
      await execute(conn, 'INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)', [key, JSON.stringify(value)]);
    }
    if (userCount === 0) {
      if (demoMode) {
        for (const [name, email, password, role] of [
          ['Administradora Demo', 'admin@stockia.local', 'DemoAdmin2026!', 'admin'],
          ['Operador Demo', 'operator@stockia.local', 'DemoOperator2026!', 'operator'],
          ['Observador Demo', 'viewer@stockia.local', 'DemoViewer2026!', 'viewer'],
        ]) {
          await execute(conn, 'INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
            [randomUUID(), name, email, await hashPassword(password), role, now]);
        }
        await seedDemo(conn, now);
      } else {
        const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
        const password = process.env.INITIAL_ADMIN_PASSWORD;
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          || !password || password.length < 12 || password.length > 256) {
          fail(500, 'Configura INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD (12 a 256 caracteres) para iniciar el modo real.');
        }
        await execute(conn, 'INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
          [randomUUID(), 'Administrador', email, await hashPassword(password), 'admin', now]);
      }
    }
    if (demoMode) await ensureDemoSuppliers(conn, now);
    await execute(conn, "INSERT OR IGNORE INTO metadata (key,value) VALUES ('dataset_origin',?)", [demoMode ? 'demo' : 'live']);
    await execute(conn, 'DELETE FROM sessions WHERE expires_at <= ?', [now]);
  });
  return db;
}
async function ensureDemoSuppliers(conn, now) {
  if (Number((await one(conn, 'SELECT COUNT(*) AS count FROM suppliers')).count) > 0) return;
  const suppliers = [
    ['Distribuidora Andina', 'María Quispe', 'ventas@andina.pe', '+51 987 111 222', 'Alimentos', 'Entrega en 48 horas.'],
    ['Bebidas del Norte', 'Carlos Rojas', 'pedidos@bebidasnorte.pe', '+51 976 333 444', 'Bebidas', 'Pedido mínimo de 12 unidades.'],
    ['Limpieza Total', 'Ana Torres', 'contacto@limpiezatotal.pe', '+51 965 555 666', 'Limpieza', 'Atención de lunes a viernes.'],
  ];
  for (const [name, contactName, email, phone, category, notes] of suppliers) {
    const id = randomUUID();
    await execute(conn, `INSERT INTO suppliers (id,name,contact_name,email,phone,notes,created_at)
      VALUES (?,?,?,?,?,?,?)`, [id, name, contactName, email, phone, notes, now]);
    await execute(conn, 'UPDATE products SET supplier_id=? WHERE category=? AND supplier_id IS NULL', [id, category]);
  }
}

async function seedDemo(conn, now) {
  const products = [
    ['Atún en conserva', 'ALI-001', 'Alimentos', 210, 42, 60, 10, 'A1'],
    ['Fideos spaghetti', 'ALI-002', 'Alimentos', 500, 8, 40, 10, 'A2'],
    ['Arroz extra', 'ALI-003', 'Alimentos', 1000, 28, 40, 8, 'A3'],
    ['Aceite vegetal', 'ALI-004', 'Alimentos', 900, 0, 30, 6, 'B1'],
    ['Leche evaporada', 'BEB-001', 'Bebidas', 400, 32, 48, 10, 'B2'],
    ['Detergente líquido', 'LIM-001', 'Limpieza', 1000, 18, 24, 5, 'B3'],
  ];
  const ids = [];
  for (const [name, sku, category, unitWeight, quantity, capacity, minStock, label] of products) {
    const productId = randomUUID(), shelfId = randomUUID(), sensorId = `DEMO-${label}`;
    ids.push({ shelfId, name, label, unitWeight, quantity });
    await execute(conn, 'INSERT INTO products (id,name,sku,category,unit_weight,description) VALUES (?,?,?,?,?,?)',
      [productId, name, sku, category, unitWeight, 'Producto de demostración.']);
    const weight = unitWeight * quantity;
    await execute(conn, `INSERT INTO shelves
      (id,name,sensor_id,location,product_id,capacity,min_stock,weight,quantity,trustworthy_weight,last_raw,last_reading)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [shelfId, `Repisa ${label}`, sensorId, `Pasillo ${label[0]} · Almacén demo`, productId, capacity, minStock, weight, quantity, weight, weight, now]);
    await execute(conn, `INSERT INTO readings (id,shelf_id,sensor_id,raw_weight,effective_weight,motion,unknown,created_at,simulated)
      VALUES (?,?,?,?,?,0,0,?,1)`, [randomUUID(), shelfId, sensorId, weight, weight, now]);
    await syncStockAlerts(conn, await shelfRow(conn, shelfId), true, now);
  }
  // A clearly simulated, coherent seven-day history ending at the seeded quantities.
  const first = ids[0], second = ids[2];
  for (let day = 6; day >= 0; day--) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - day);
    for (const [item, direction, units] of [[first, 'in', 2], [second, 'out', 1]]) {
      const after = direction === 'in' ? item.quantity - day * units : item.quantity + day * units;
      const before = direction === 'in' ? after - units : after + units;
      await execute(conn, `INSERT INTO movements
        (id,shelf_id,shelf_name,product_name,type,quantity,before_weight,after_weight,motion,created_at,simulated)
        VALUES (?,?,?,?,?,?,?,?,1,?,1)`,
      [randomUUID(), item.shelfId, `Repisa ${item.label}`, item.name, direction, units, before * item.unitWeight, after * item.unitWeight, date.toISOString()]);
    }
  }
}
