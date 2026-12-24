import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Reads TEST_DATABASE_URL from the .env file at the top of the project, if there is one.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Test files share one database, so they must not run at the same time.
export default defineConfig({
  test: { fileParallelism: false },
  // Otherwise the test runner loads a second copy of graphql, which does not recognise our errors.
  resolve: { alias: { graphql: fileURLToPath(import.meta.resolve('graphql')) } },
});
