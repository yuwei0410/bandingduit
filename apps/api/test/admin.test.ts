import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '../src/db/client';
import { guides, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { seedProducts } from '../src/db/seed-products';
import { createApp } from '../src/server';
import { type Answer, listen, resetTestDb, type TestApi } from './helpers';
import { admin, demoSession, ownerSession, strangerSession } from './session';

let db: Db;
let close: () => Promise<void>;
let api: TestApi;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  api = await listen(createApp(db, admin));
});

afterEach(async () => {
  api.stop();
  await close();
});

const ALL = '{ adminProducts { visible product { slug } } }';
const CARDS = '{ products(category: "cards") { slug } }';
const cardCount = seedProducts.filter(({ category }) => category === 'cards').length;
const codeOf = async (answer: Promise<Answer>) => (await answer).errors?.[0]?.extensions?.code;

test('visitors cannot read admin data', async () => {
  for (const query of [ALL, '{ adminGuides { visible } }', '{ adminProduct(slug: "hlb-wise") { visible } }',
    '{ adminGuide(slug: "cashback-vs-points") { visible } }']) {
    expect(await codeOf(api.ask(query)), query).toBe('UNAUTHENTICATED');
  }
});

test('a stranger with a GitHub account cannot read it either', async () => {
  expect(await codeOf(api.ask(ALL, await strangerSession()))).toBe('FORBIDDEN');
});

test('everyone can ask who they are', async () => {
  const question = '{ viewer { role login } }';
  expect((await api.ask(question)).data.viewer).toEqual({ role: 'NONE', login: null });
  expect((await api.ask(question, await ownerSession())).data.viewer)
    .toEqual({ role: 'OWNER', login: 'yuwei0410' });
});

test('owner and demo see hidden products and guides, visitors do not', async () => {
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'hlb-wise'));
  await db.update(guides).set({ visible: false }).where(eq(guides.slug, 'cashback-vs-points'));
  for (const session of [await ownerSession(), await demoSession()]) {
    const { data } = await api.ask(
      `{ adminProducts { visible product { slug } } adminGuides { visible guide { slug } }
         adminProduct(slug: "hlb-wise") { visible product { name } }
         adminGuide(slug: "cashback-vs-points") { visible }
         products(category: "cards") { slug } guides { slug } product(category: "cards", slug: "hlb-wise") { slug } }`,
      session);
    expect(data.adminProducts).toHaveLength(seedProducts.length);
    expect(data.adminProducts).toContainEqual({ visible: false, product: { slug: 'hlb-wise' } });
    expect(data.adminGuides).toHaveLength(5);
    expect(data.adminProduct).toEqual({ visible: false, product: { name: 'HLB WISE' } });
    expect(data.adminGuide).toEqual({ visible: false });
    expect(data.products).toHaveLength(cardCount - 1);
    expect(data.guides).toHaveLength(4);
    expect(data.product).toBeNull();
  }
});

test('without a secret the public site still works and admin stays closed', async () => {
  const plain = await listen(createApp(db));
  expect((await plain.ask(CARDS)).data.products).toHaveLength(cardCount);
  expect(await codeOf(plain.ask(ALL, await ownerSession()))).toBe('UNAUTHENTICATED');
  plain.stop();
});
