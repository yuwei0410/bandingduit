import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { guides, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { seedProducts } from '../src/db/seed-products';
import { listProducts } from '../src/products/repo';
import { findGuide, listGuides } from '../src/repo';
import { resetTestDb } from './helpers';

let db: Awaited<ReturnType<typeof resetTestDb>>['db'];
let close: () => Promise<void>;

beforeEach(async () => ({ db, close } = await resetTestDb()));
afterEach(() => close());

test('seed adds the guides and the real products, and nothing made up', async () => {
  await seed(db);
  expect(await listGuides(db)).toHaveLength(5);
  const stored = await db.select({ slug: products.slug, visible: products.visible }).from(products);
  expect(stored.map(({ slug }) => slug).sort()).toEqual(seedProducts.map(({ slug }) => slug).sort());
});

test('seeding twice adds nothing, keeps edits and shows nothing that was hidden', async () => {
  await seed(db);
  await db.update(guides).set({ title: 'Edited' }).where(eq(guides.slug, 'cashback-vs-points'));
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'hlb-wise'));
  await seed(db);
  expect(await listGuides(db)).toHaveLength(5);
  expect((await findGuide(db, 'cashback-vs-points'))?.title).toBe('Edited');
  expect(await listProducts(db)).toHaveLength(seedProducts.length - 1);
});

test('products are ordered by name, whatever its capitals, and guides are found by slug', async () => {
  await seed(db);
  const names = (await listProducts(db)).map(({ name }) => name);
  // Databases sort capitals differently, so the order must not be left to the one in use.
  expect(names).toEqual(names.toSorted((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)));
  expect((await findGuide(db, 'cashback-vs-points'))?.title).toBeTruthy();
  expect(await findGuide(db, 'nope')).toBeNull();
});

test('the test database helper refuses a non-test database', async () => {
  await expect(resetTestDb('postgres://u:p@localhost:5432/bandingduit')).rejects.toThrow('_test');
});
