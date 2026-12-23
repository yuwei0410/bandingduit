import { createDb } from './db/client';
import { runMigrations } from './db/migrate';
import { seed } from './db/seed';
import { createApp } from './server';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. See .env.example.');

  const { db, close } = createDb(url);
  await runMigrations(db);
  await seed(db);

  const port = Number(process.env.PORT ?? 4000);
  const server = createApp(db);
  server.listen(port, () => console.log(`API listening on port ${port}`));

  process.on('SIGTERM', () => server.close(() => void close()));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
