import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '../src/db/client';
import { products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { seedProducts } from '../src/db/seed-products';
import { findProduct, listProducts } from '../src/products/repo';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
import { madeUpProducts, seedMadeUp } from './made-up';

let db: Db;
let close: () => Promise<void>;
let api: TestApi;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  api = await listen(createApp(db));
});
afterEach(async () => {
  api.stop();
  await close();
});

const FIELDS = 'category slug provider name summary benefits details sourceName sourceUrl asOf';

test('the seed adds every real product, and keeps edits when it runs again', async () => {
  await seed(db);
  expect(await listProducts(db)).toHaveLength(seedProducts.length);
  const [{ slug }] = seedProducts;
  expect(await findProduct(db, 'cards', slug)).toEqual(seedProducts[0]);
  await db.update(products).set({ summary: 'Edited' }).where(eq(products.slug, slug));
  await seed(db);
  expect(await listProducts(db)).toHaveLength(seedProducts.length);
  expect((await findProduct(db, 'cards', slug))?.summary).toBe('Edited');
});

test('visitors get every field, in order of name, and unknown stays null', async () => {
  await seedMadeUp(db);
  const { data, errors } = await api.ask(`{ products(category: "cards") { ${FIELDS} } }`);
  expect(errors).toBeUndefined();
  const names = (data.products as { name: string }[]).map(({ name }) => name);
  expect(names).toEqual(madeUpProducts.map(({ name }) => name).sort());
  expect(data.products).toContainEqual(madeUpProducts.find(({ slug }) => slug === 'rimba-fuel'));
  expect(data.products).toContainEqual(madeUpProducts.find(({ slug }) => slug === 'ombak-mystery'));
});

test('visitors get the five savings accounts', async () => {
  await seed(db);
  const { data, errors } = await api.ask('{ products(category: "savings") { name } }');
  expect(errors).toBeUndefined();
  expect((data.products as { name: string }[]).map(({ name }) => name)).toEqual([
    'AEON Bank Savings Account-i', 'Boost Bank Savings Account', 'GXBank GX Account',
    'Maybank Basic Savings Account', 'Ryt Bank Savings Account',
  ]);
});

test('visitors get the five investment providers', async () => {
  await seed(db);
  const { data, errors } = await api.ask('{ products(category: "investments") { name } }');
  expect(errors).toBeUndefined();
  expect((data.products as { name: string }[]).map(({ name }) => name))
    .toEqual(['Moomoo', 'Rakuten Trade', 'StashAway', 'Wahed', 'Webull']);
});

test('visitors get the five personal loans', async () => {
  await seed(db);
  const { data, errors } = await api.ask('{ products(category: "loans") { name } }');
  expect(errors).toBeUndefined();
  expect((data.products as { name: string }[]).map(({ name }) => name)).toEqual([
    'Alliance Bank Personal Loan', 'CIMB Cash Plus Personal Loan', 'GXBank FlexiCredit', 'Maybank Personal Loan',
    'RHB Personal Financing',
  ]);
});

test('a hidden product is not returned', async () => {
  await seedMadeUp(db);
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'awan-lite'));
  const { data } = await api.ask(`{ products(category: "cards") { slug }
    product(category: "cards", slug: "awan-lite") { slug } }`);
  expect(data.products).toHaveLength(madeUpProducts.length - 1);
  expect(data.product).toBeNull();
});

test('one product is found by category and web name', async () => {
  await seedMadeUp(db);
  const find = async (category: string, slug: string) =>
    (await api.ask(`{ product(category: "${category}", slug: "${slug}") { name } }`)).data?.product;
  expect(await find('cards', 'awan-lite')).toEqual({ name: 'Awan Lite' });
  expect(await find('cards', 'nope')).toBeNull();
  // A product of another category must not open under this address.
  await db.update(products).set({ category: 'loans' }).where(eq(products.slug, 'awan-lite'));
  expect(await find('cards', 'awan-lite')).toBeNull();
});

test('an unknown category is an error that the website will not keep', async () => {
  for (const query of ['{ products(category: "nope") { slug } }',
    '{ product(category: "nope", slug: "awan-lite") { slug } }']) {
    const response = await fetch(api.base, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }),
    });
    expect(response.status).toBe(400); // the website keeps answers with 200 for five minutes
    const { errors } = await response.json();
    expect(errors[0]).toMatchObject({
      message: 'There is no such category.', extensions: { code: 'BAD_USER_INPUT' },
    });
  }
});
