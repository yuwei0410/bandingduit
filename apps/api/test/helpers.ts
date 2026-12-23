import { sql } from 'drizzle-orm';
import { createDb } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';

/** Empties the test database. Refuses anything not named like a test database. */
export async function resetTestDb(url = process.env.TEST_DATABASE_URL) {
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL database name must end in _test');
  }
  const handle = createDb(url);
  await handle.db.execute(sql`drop schema if exists drizzle cascade`);
  await handle.db.execute(sql`drop schema if exists public cascade`);
  await handle.db.execute(sql`create schema public`);
  await runMigrations(handle.db);
  return handle;
}
