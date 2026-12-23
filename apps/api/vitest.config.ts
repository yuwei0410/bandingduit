import { defineConfig } from 'vitest/config';

// Test files share one database, so they must not run at the same time.
export default defineConfig({ test: { fileParallelism: false } });
