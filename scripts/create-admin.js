import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}

const { initializeDatabase, execute, one, writeTransaction, hashPassword } =
  await import('../server/db.js');

const email = process.env.CREATE_ADMIN_EMAIL;
const password = process.env.CREATE_ADMIN_PASSWORD;
const name = 'Administrador';

if (!email || !password) {
  throw new Error(
    'Configura CREATE_ADMIN_EMAIL y CREATE_ADMIN_PASSWORD antes de ejecutar el script.',
  );
}

await initializeDatabase();

await writeTransaction(async conn => {
  const existing = await one(conn, 'SELECT id FROM users WHERE email=?', [email]);
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  if (existing) {
    await execute(
      conn,
      'UPDATE users SET name=?,password_hash=?,role=? WHERE id=?',
      [name, passwordHash, 'admin', existing.id],
    );
  } else {
    await execute(
      conn,
      'INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)',
      [randomUUID(), name, email, passwordHash, 'admin', now],
    );
  }
});

console.log(`Administrador creado: ${email}`);
