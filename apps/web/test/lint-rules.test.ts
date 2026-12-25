import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

// The architecture rules in eslint.config.mjs, tried on code that breaks them. Each path must be a
// real file, because the type-aware rules only read files of the project.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../..', import.meta.url)) });
const RULES = ['no-restricted-imports', 'no-restricted-syntax'];
const PUBLIC_PAGE = 'apps/web/src/app/cards/page.tsx';
const ADMIN_PAGE = 'apps/web/src/app/admin/page.tsx';
const AUTH_ROUTE = 'apps/web/src/app/api/auth/callback/route.ts';
const API_FILE = 'apps/api/src/server.ts';
const GEMINI = ['https://generative', 'language.googleapis.com'].join('');

async function complaints(filePath: string, code: string) {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.filter((message) => RULES.includes(message.ruleId ?? '')).map((m) => m.message);
}

test.each([
  [PUBLIC_PAGE, "import pg from 'pg';", 'database'],
  [PUBLIC_PAGE, "import { sql } from 'drizzle-orm';", 'database'],
  [ADMIN_PAGE, "import { drizzle } from 'drizzle-orm/node-postgres';", 'database'],
  [PUBLIC_PAGE, "import { cards } from '../../../../api/src/db/schema';", 'database'],
  [PUBLIC_PAGE, "import { cookies } from 'next/headers';", 'cookies'],
  [PUBLIC_PAGE, "import { adminRequest } from '@/lib/admin-api';", 'cookies'],
  [PUBLIC_PAGE, "export const f = (r: { cookies: string }) => r.cookies;", 'cookies'],
  [PUBLIC_PAGE, `export const url = '${GEMINI}';`, 'apps/ai'],
  [ADMIN_PAGE, `export const url = \`${GEMINI}/v1\`;`, 'apps/ai'],
  [API_FILE, `export const url = '${GEMINI}';`, 'apps/ai'],
  [API_FILE, "import { GoogleGenAI } from '@google/genai';", 'apps/ai'],
])('%s may not contain: %s', async (file, code, reason) => {
  expect(await complaints(file, code)).toEqual([expect.stringContaining(reason)]);
}, 30_000);

test.each([
  [ADMIN_PAGE, "import { cookies } from 'next/headers';"],
  [AUTH_ROUTE, 'export const f = (r: { cookies: string }) => r.cookies;'],
  [PUBLIC_PAGE, "import { headers } from 'next/headers';"],
  [API_FILE, "import pg from 'pg';"],
  ['apps/web/test/fixtures.ts', "import { cards } from '../../api/src/db/seed-data';"],
])('%s may contain: %s', async (file, code) => {
  expect(await complaints(file, code)).toEqual([]);
}, 30_000);
