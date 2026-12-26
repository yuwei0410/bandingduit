import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';

/** Runs only the first migrations, to try the later ones on a database that already holds something. */
export async function runFirstMigrations(db: Parameters<typeof runMigrations>[0], count: number) {
  const folder = mkdtempSync(path.join(tmpdir(), 'migrations-'));
  cpSync(fileURLToPath(new URL('../drizzle', import.meta.url)), folder, { recursive: true });
  const journal = path.join(folder, 'meta/_journal.json');
  const content = JSON.parse(readFileSync(journal, 'utf8')) as { entries: unknown[] };
  writeFileSync(journal, JSON.stringify({ ...content, entries: content.entries.slice(0, count) }));
  await migrate(db, { migrationsFolder: folder });
  rmSync(folder, { recursive: true });
}

/** Empties the test database. Refuses anything not named like a test database. */
export async function resetTestDb(url = process.env.TEST_DATABASE_URL, migrations?: number) {
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL database name must end in _test');
  }
  const handle = createDb(url);
  await handle.db.execute(sql`drop schema if exists drizzle cascade`);
  await handle.db.execute(sql`drop schema if exists public cascade`);
  await handle.db.execute(sql`create schema public`);
  if (migrations === undefined) await runMigrations(handle.db);
  else await runFirstMigrations(handle.db, migrations);
  return handle;
}

export interface Answer {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test asks for other data
  data: any;
  errors?: { message: string; extensions?: { code?: string } }[];
}
export type TestApi = Awaited<ReturnType<typeof listen>>;

/** Starts the server on a free port and asks it questions, optionally as somebody. */
export async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/graphql`;
  return {
    base: url,
    async ask(query: string, session?: string, variables?: unknown): Promise<Answer> {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(session && { authorization: session }) },
        body: JSON.stringify({ query, variables }),
      });
      return (await response.json()) as Answer;
    },
    stop: () => void server.close(),
  };
}
