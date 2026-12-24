import { createAiClient, readAiConfig } from './ask/client';
import { deleteOldUses } from './ask/uses';
import { readAdminConfig } from './auth';
import { createAnnouncer, readWebhookConfig } from './callback/announce';
import { deleteOldRequests } from './callback/repo';
import { createDb } from './db/client';
import { runMigrations } from './db/migrate';
import { seed } from './db/seed';
import { createApp, stopServer } from './server';

/** The underlying reason, for example "ECONNREFUSED ..." or "password authentication failed". */
function reason(error: unknown): string {
  const cause = (error instanceof Error && error.cause) || error;
  const { code, message } = cause as { code?: string; message?: string };
  return [code, message].filter(Boolean).join(' ');
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. See .env.example.');

  const { db, close } = createDb(url);
  try {
    await runMigrations(db);
    await seed(db);
    await deleteOldRequests(db);
    await deleteOldUses(db);
  } catch (error) {
    throw new Error(`Could not set up the database. Check DATABASE_URL.\nReason: ${reason(error)}`);
  }

  const port = Number(process.env.PORT ?? 4000);
  const webhook = readWebhookConfig(process.env);
  const announcer = webhook && createAnnouncer(db, webhook);
  const aiConfig = readAiConfig(process.env);
  const ai = aiConfig && createAiClient(aiConfig);
  const server = createApp(db, readAdminConfig(process.env), announcer, ai);
  server.listen(port, () => console.log(`API listening on port ${port}`));
  void announcer?.run(); // messages left from before the restart

  process.on('SIGTERM', () => {
    announcer?.stop();
    void stopServer(server).then(close);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
