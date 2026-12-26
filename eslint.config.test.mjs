// Tries the architecture rules of eslint.config.mjs on code that breaks them; `npm run lint` runs it.
// It stays out of the apps, because hosting builds them without ESLint.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

// Each path must be a real file, because the type-aware rules only read files of the project.
const eslint = new ESLint({ cwd: import.meta.dirname });
const RULES = ['no-restricted-imports', 'no-restricted-syntax'];
const PUBLIC_PAGE = 'apps/web/src/app/[category]/page.tsx';
const ADMIN_PAGE = 'apps/web/src/app/admin/page.tsx';
const AUTH_ROUTE = 'apps/web/src/app/api/auth/callback/route.ts';
const API_FILE = 'apps/api/src/server.ts';
const CATALOGUE_FILE = 'packages/catalogue/src/index.ts';
const GEMINI = 'https://generativelanguage.googleapis.com';

async function complaints(filePath, code) {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  assert.deepEqual(messages.filter((message) => message.fatal), []);
  return messages.filter((message) => RULES.includes(message.ruleId)).map((m) => m.message);
}

const FORBIDDEN = [
  [PUBLIC_PAGE, "import pg from 'pg';", 'database'],
  [PUBLIC_PAGE, "import { sql } from 'drizzle-orm';", 'database'],
  [ADMIN_PAGE, "import { drizzle } from 'drizzle-orm/node-postgres';", 'database'],
  [PUBLIC_PAGE, "import { products } from '../../../../api/src/db/schema';", 'database'],
  [PUBLIC_PAGE, "import { cookies } from 'next/headers';", 'cookies'],
  [PUBLIC_PAGE, "import { adminRequest } from '@/lib/admin-api';", 'cookies'],
  [PUBLIC_PAGE, 'export const f = (r: { cookies: string }) => r.cookies;', 'cookies'],
  [PUBLIC_PAGE, `export const url = '${GEMINI}';`, 'apps/ai'],
  [ADMIN_PAGE, `export const url = \`${GEMINI}/v1\`;`, 'apps/ai'],
  [API_FILE, `export const url = '${GEMINI}';`, 'apps/ai'],
  [API_FILE, "import { GoogleGenAI } from '@google/genai';", 'apps/ai'],
  [CATALOGUE_FILE, "import { sql } from 'drizzle-orm';", 'database'],
  [CATALOGUE_FILE, "import { products } from '../../../apps/api/src/db/schema';", 'share'],
  [CATALOGUE_FILE, "import { useState } from 'react';", 'share'],
];

const ALLOWED = [
  [ADMIN_PAGE, "import { cookies } from 'next/headers';"],
  [AUTH_ROUTE, 'export const f = (r: { cookies: string }) => r.cookies;'],
  [PUBLIC_PAGE, "import { headers } from 'next/headers';"],
  [API_FILE, "import pg from 'pg';"],
  ['apps/web/test/fixtures.ts', "import { seedProducts } from '../../api/src/db/seed-products';"],
];

for (const [file, code, reason] of FORBIDDEN) {
  test(`${file} may not contain: ${code}`, async () => {
    const found = await complaints(file, code);
    assert.equal(found.length, 1);
    assert.ok(found[0].includes(reason), found[0]);
  });
}

for (const [file, code] of ALLOWED) {
  test(`${file} may contain: ${code}`, async () => {
    assert.deepEqual(await complaints(file, code), []);
  });
}
