import { spawnSync } from 'node:child_process';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { getIntrospectionQuery } from 'graphql';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { resetTestDb } from './helpers';

let server: Server;
let lastStatus: number;
let base: string;
let close: () => Promise<void>;

beforeEach(async () => {
  const handle = await resetTestDb();
  close = handle.close;
  await seed(handle.db);
  server = createApp(handle.db);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.close();
  await close();
  vi.restoreAllMocks();
});

async function query(source: string) {
  const response = await fetch(`${base}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: source }),
  });
  lastStatus = response.status;
  return response.json();
}

test('returns every guide field', async () => {
  const body = await query(`{
    guides { slug title summary body }
    guide(slug: "cashback-vs-points") { title }
  }`);
  expect(body.errors).toBeUndefined();
  expect(body.data.guides).toHaveLength(5);
  expect(body.data.guide.title).toContain('Cashback');
});

test('an unknown product or guide is null, not an error', async () => {
  const body = await query('{ product(category: "cards", slug: "nope") { slug } guide(slug: "nope") { slug } }');
  expect(body).toEqual({ data: { product: null, guide: null } });
});

test('the questions of the first website are gone', async () => {
  for (const source of [
    '{ cards { slug } }', '{ card(slug: "awan-lite") { slug } }', '{ banks { slug } }', '{ adminCards { visible } }',
    '{ adminCard(slug: "awan-lite") { visible } }', 'mutation { createCard(input: {}) { slug } }',
    'mutation { updateCard(slug: "x", input: {}) { slug } }', '{ callbackRequests { cardName } }',
    `mutation { requestCallback(input: { id: "1", attempt: 1, name: "A", phone: "1", email: "a", cardSlug: "x" }) {
      saved } }`,
  ]) {
    const body = await query(source);
    expect(body.errors?.[0].message, source).toMatch(/Cannot query field|is not defined by type/);
    expect(lastStatus, source).not.toBe(503);
  }
  const { data } = await query('{ __type(name: "AskSourceKind") { enumValues { name } } }');
  expect((data as { __type: { enumValues: { name: string }[] } }).__type.enumValues.map(({ name }) => name))
    .toEqual(['PRODUCT', 'PRODUCT_LIST', 'GUIDE']);
});

test('database errors are not leaked', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await close();
  const body = await query('{ products(category: "cards") { slug } }');
  expect(body.errors[0].message).toBe('Unexpected error.');
  // The website's cache stores 200 answers, so a failure must not look like one.
  expect(lastStatus).toBe(503);
  expect(JSON.stringify(body)).not.toMatch(/pool|select/i);
  expect(log).toHaveBeenCalled();
});

test('a mistake in the question is not reported as an outage', async () => {
  const body = await query('{ nonsense }');
  expect(lastStatus).not.toBe(503);
  expect(body.errors[0].message).toContain('nonsense');
});

test('an oversized request is refused', async () => {
  const response = await fetch(`${base}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: '{ products(category: "cards") { slug } }', padding: 'x'.repeat(40_000) }),
  });
  expect(response.status).toBe(413);
});

test('a request that asks for the same data hundreds of times is refused', async () => {
  const aliases = Array.from({ length: 400 }, (_, i) => `a${i}: products(category: "cards") { slug }`).join(' ');
  const body = await query(`{ ${aliases} }`);
  expect(body.data).toBeUndefined();
  expect(body.errors[0].message).toContain('too many fields');
});

test('repeating fields through fragments is counted too', async () => {
  const fields = Array.from({ length: 40 }, (_, i) => `s${i}: summary`).join(' ');
  const roots = Array.from({ length: 10 }, (_, i) => `a${i}: products(category: "cards") { ...F }`).join(' ');
  const body = await query(`{ ${roots} } fragment F on Product { ${fields} }`);
  expect(body.errors[0].message).toContain('too many fields');
});

test('fragments that only refer to each other are rejected quickly', async () => {
  const chain = Array.from({ length: 30 }, (_, i) => `fragment F${i} on Query { ...F${i + 1} ...F${i + 1} }`);
  const body = await query(`{ ...F0 } ${chain.join(' ')}`);
  expect(body.errors).toBeDefined();
});

test('the query explorer can still read the schema', async () => {
  const body = await query(getIntrospectionQuery());
  expect(body.errors).toBeUndefined();
});

test('health answers without the database', async () => {
  await close();
  const response = await fetch(`${base}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(response.headers.get('access-control-allow-origin')).toBe('*'); // visitors' browsers wake it
});

test('start fails with a clear message when DATABASE_URL is missing', () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/start.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env,
    encoding: 'utf8',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('DATABASE_URL is not set');
});

test('start explains a database it cannot reach, without printing the password', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/start.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: 'postgres://user:s3cretpw@127.0.0.1:1/none' },
    encoding: 'utf8',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Check DATABASE_URL');
  expect(result.stderr).toContain('ECONNREFUSED');
  expect(result.stderr + result.stdout).not.toContain('s3cretpw');
});

test('other websites cannot read the API from a browser', async () => {
  const response = await fetch(`${base}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://example.com' },
    body: JSON.stringify({ query: '{ products(category: "cards") { slug } }' }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('access-control-allow-origin')).toBeNull();
});
