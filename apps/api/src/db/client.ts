import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;

export function createDb(url: string): { db: Db; close: () => Promise<void> } {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  // Hosted databases drop idle connections. Without this handler that would crash the server.
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  let closed: Promise<void> | undefined;
  return { db: drizzle(pool, { schema }), close: () => (closed ??= pool.end()) };
}
