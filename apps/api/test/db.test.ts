import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { cards } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { findCard, findGuide, listCards, listGuides } from '../src/repo';
import { resetTestDb } from './helpers';

let db: Awaited<ReturnType<typeof resetTestDb>>['db'];
let close: () => Promise<void>;

beforeEach(async () => ({ db, close } = await resetTestDb()));
afterEach(() => close());

test('seed creates the demo catalogue', async () => {
  await seed(db);
  expect(await listCards(db)).toHaveLength(12);
  expect(await listGuides(db)).toHaveLength(5);
  expect(await findCard(db, 'rimba-fuel')).toMatchObject({
    annualFeeRm: 150, cashbackPercent: 8, hasTravelPerks: false,
    minAnnualIncomeRm: 36000, interestRatePercent: 18,
    bank: { slug: 'rimba', name: 'Rimba Demo Bank' },
  });
});

test('seeding twice adds nothing and keeps edits', async () => {
  await seed(db);
  await db.update(cards).set({ annualFeeRm: 999 }).where(eq(cards.slug, 'awan-lite'));
  await seed(db);
  expect(await listCards(db)).toHaveLength(12);
  expect(await listGuides(db)).toHaveLength(5);
  expect((await findCard(db, 'awan-lite'))?.annualFeeRm).toBe(999);
});

test('hidden cards are not returned', async () => {
  await seed(db);
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  expect(await listCards(db)).toHaveLength(11);
  expect(await findCard(db, 'awan-lite')).toBeNull();
});

test('cards are ordered by name and guides are found by slug', async () => {
  await seed(db);
  const names = (await listCards(db)).map((c) => c.name);
  expect(names).toEqual([...names].sort());
  expect((await findGuide(db, 'cashback-vs-points'))?.title).toBeTruthy();
  expect(await findGuide(db, 'nope')).toBeNull();
});

test('the test database helper refuses a non-test database', async () => {
  await expect(resetTestDb('postgres://u:p@localhost:5432/bandingduit')).rejects.toThrow('_test');
});
