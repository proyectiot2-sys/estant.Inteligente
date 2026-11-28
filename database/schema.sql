-- Esquema SQLite / Turso (libSQL) para Stockia

CREATE TABLE IF NOT EXISTS metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','operator','viewer')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
  category TEXT NOT NULL,
  unit_weight REAL NOT NULL CHECK(unit_weight > 0),
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS shelves (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sensor_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  location TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  capacity INTEGER NOT NULL CHECK(capacity > 0),
  min_stock INTEGER NOT NULL CHECK(min_stock >= 0 AND min_stock <= capacity),
  weight REAL NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  trustworthy_weight REAL NOT NULL DEFAULT 0,
  last_raw REAL,
  last_reading TEXT,
  tare REAL NOT NULL DEFAULT 0,
  calibration REAL NOT NULL DEFAULT 1 CHECK(calibration > 0),
  anomaly INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS readings (
  id TEXT PRIMARY KEY,
  shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
  sensor_id TEXT NOT NULL,
  raw_weight REAL NOT NULL CHECK(raw_weight >= 0),
  effective_weight REAL NOT NULL,
  motion INTEGER NOT NULL,
  unknown INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  simulated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS movements (
  id TEXT PRIMARY KEY,
  shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
  shelf_name TEXT NOT NULL,
  product_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('in','out')),
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  before_weight REAL NOT NULL,
  after_weight REAL NOT NULL,
  motion INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  simulated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
  shelf_name TEXT NOT NULL,
  product_name TEXT NOT NULL,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  simulated INTEGER NOT NULL,
  resolved_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS alerts_active ON alerts(shelf_id,type) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS movements_created ON movements(created_at);
CREATE INDEX IF NOT EXISTS readings_shelf_created ON readings(shelf_id,created_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  shelf_id TEXT REFERENCES shelves(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);
