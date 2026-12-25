import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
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
