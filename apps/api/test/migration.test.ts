import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createDb, type Db } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';
import { resetTestDb, runFirstMigrations } from './helpers';

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await resetTestDb(undefined, 4)));
afterEach(() => close());

const rows = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows;
const LAST = 'The figures on this site are made up for demonstration. '
  + 'For a real card, read the product disclosure sheet from the bank.';

/** The database as it was when only made-up cards existed. */
async function oldContent() {
  await db.execute(sql`insert into banks (slug, name) values ('rimba', 'Rimba Demo Bank')`);
  await db.execute(sql`insert into cards (slug, bank_id, name, annual_fee_rm, cashback_bps, has_travel_perks,
    min_annual_income_rm, interest_rate_bps, summary, perks, visible) values
    ('rimba-fuel', 1, 'Rimba Fuel', 150, 800, false, 36000, 1800, 'For drivers.', '{Petrol,Roadside}', true),
    ('rimba-old', 1, 'Rimba Old', 0, 0, true, 10000000, 1799, 'Hidden.', '{None}', false)`);
}
const addRequest = async (cardId: number) => {
  const id = randomUUID();
  await db.execute(sql`insert into callback_requests (id, name, phone, email, card_id, attempt, visitor)
    values (${id}, 'A', '0123456789', 'a@example.com', ${cardId}, 1, 'v')`);
  return id;
};
/** After the first of the two steps (0004), which every database that is online has been through. */
const runStepOne = () => runFirstMigrations(db, 5);
/** A request as the API of that time saved it: with a card, a product or both. */
async function addLaterRequest(name: string, cardId: number | null, productId: number | null) {
  const id = randomUUID();
  await db.execute(sql`insert into callback_requests (id, name, phone, email, card_id, product_id, attempt, visitor)
    values (${id}, ${name}, '0123456789', 'a@example.com', ${cardId}, ${productId}, 1, 'v')`);
  return id;
}
const addPassage = (kind: string, slug: string) => db.execute(sql`insert into passages
  (kind, slug, position, hash, title, text, embedding)
  values (${kind}, ${slug}, 0, 'h', 'T', 'x', ${`[${new Array(768).fill(1).join()}]`}::vector)`);
const idOf = async (slug: string) =>
  (await rows(sql`select id from products where slug = ${slug}`))[0]?.id as number;
const tableExists = async (table: string) =>
  (await rows(sql`select to_regclass(${table}) is not null as found`))[0].found;

/** A database after 0004 that the old API has gone on writing to. */
async function usedSinceStepOne() {
  await oldContent();
  await runStepOne();
  // A card added since then has no product yet.
  await db.execute(sql`insert into cards (slug, bank_id, name, annual_fee_rm, cashback_bps, has_travel_perks,
    min_annual_income_rm, interest_rate_bps, summary, perks, visible)
    values ('rimba-new', 1, 'Rimba New', 80, 250, true, 30000, 1500, 'Added later.', '{Lounge}', true)`);
  await db.execute(sql`insert into products (category, slug, provider, name, summary, benefits, details,
    source_name, source_url, as_of) values ('cards', 'real-card', 'A bank', 'Real Card', 'S', '{B}', '{}',
    'A page', 'https://example.com', '2026-12-25')`);
  for (const [kind, slug] of [['card', 'rimba-fuel'], ['card', 'rimba-new'], ['product', 'real-card'],
    ['guide', 'a-guide']]) await addPassage(kind, slug);
}

test('made-up cards become hidden products, and requests keep theirs', async () => {
  await oldContent();
  const id = await addRequest(1);
  await runStepOne();

  const products = await rows(sql`select * from products order by slug`);
  expect(products).toHaveLength(2);
  expect(products[0]).toMatchObject({
    category: 'cards', slug: 'rimba-fuel', provider: 'Rimba Demo Bank', name: 'Rimba Fuel', summary: 'For drivers.',
    benefits: ['Petrol', 'Roadside'], visible: false,
    details: {
      annualFee: 15000, cashback: 800, cashbackOn: null, travelPerks: false, minIncome: 3600000, interest: 1800,
    },
  });
  expect(products[1]).toMatchObject({ slug: 'rimba-old', visible: false });
  expect(products[1].details).toMatchObject({ minIncome: 1_000_000_000, travelPerks: true, interest: 1799 });
  expect(await rows(sql`select product_id, card_id from callback_requests where id = ${id}`))
    .toEqual([{ product_id: products[0].id, card_id: 1 }]);
  // The old website goes on showing its cards until the new one is live.
  expect(await rows(sql`select slug from cards where visible`)).toEqual([{ slug: 'rimba-fuel' }]);
});

test('an untouched guide no longer says that figures are made up, and an edited one stays', async () => {
  const slug = 'how-credit-card-interest-works';
  const add = (body: string) => db.execute(sql`insert into guides (slug, title, summary, body)
    values (${slug}, 'T', 'S', ${body})`);
  await add(`First.\n\n${LAST}`);
  await runMigrations(db);
  expect(await rows(sql`select body from guides`)).toEqual([{
    body: 'First.\n\nThe amounts in this guide are examples. '
      + 'For any card, read the product disclosure sheet from the bank.',
  }]);

  await close();
  ({ db, close } = await resetTestDb(undefined, 4));
  const edited = `First.\n\n${LAST} And ask them.`;
  await add(edited);
  await runMigrations(db);
  expect(await rows(sql`select body from guides`)).toEqual([{ body: edited }]);
});

test('the old tables go, and every card and request is kept', async () => {
  await usedSinceStepOne();
  const real = await idOf('real-card');
  const onlyCard = await addLaterRequest('Only card', 3, null);
  const onlyProduct = await addLaterRequest('Only product', null, real);
  // The old API changed the card of a request without its product.
  const corrected = await addLaterRequest('Corrected', 1, real);
  const before = await rows(sql`select * from products order by slug`);

  await runMigrations(db);

  const products = await rows(sql`select * from products order by slug`);
  expect(products.map(({ slug, visible }) => [slug, visible])).toEqual(
    [['real-card', true], ['rimba-fuel', false], ['rimba-new', false], ['rimba-old', false]]);
  expect(products.filter(({ slug }) => slug !== 'rimba-new')).toEqual(before); // nothing else changed
  expect(products[2]).toMatchObject({
    category: 'cards', provider: 'Rimba Demo Bank', name: 'Rimba New', summary: 'Added later.', benefits: ['Lounge'],
    details: {
      annualFee: 8000, cashback: 250, cashbackOn: null, travelPerks: true, minIncome: 3000000, interest: 1500,
    },
  });
  expect(await rows(sql`select id, name, product_id from callback_requests order by name`)).toEqual([
    { id: corrected, name: 'Corrected', product_id: await idOf('rimba-fuel') },
    { id: onlyCard, name: 'Only card', product_id: await idOf('rimba-new') },
    { id: onlyProduct, name: 'Only product', product_id: real },
  ]);
  expect([await tableExists('cards'), await tableExists('banks')]).toEqual([false, false]);
  expect(await rows(sql`select column_name, is_nullable from information_schema.columns
    where table_name = 'callback_requests' and column_name in ('card_id', 'product_id')`))
    .toEqual([{ column_name: 'product_id', is_nullable: 'NO' }]);
  expect(await rows(sql`select kind from passages order by kind`)).toEqual([{ kind: 'guide' }, { kind: 'product' }]);
});

test('a database from before the first step goes through both at once', async () => {
  await oldContent();
  await addRequest(1);
  await runMigrations(db);
  expect(await rows(sql`select product_id from callback_requests`))
    .toEqual([{ product_id: await idOf('rimba-fuel') }]);
  expect(await tableExists('cards')).toBe(false);
});

test('if the clean-up fails, the database stays as it was', async () => {
  await usedSinceStepOne();
  await addLaterRequest('About nothing', null, null); // no code saves this, and it cannot be carried over
  const state = () => Promise.all([
    rows(sql`select * from products order by id`), rows(sql`select * from cards order by id`),
    rows(sql`select * from banks`), rows(sql`select * from callback_requests`),
    rows(sql`select kind, slug from passages order by id`), rows(sql`select * from drizzle.__drizzle_migrations`),
  ]);
  const before = await state();
  await expect(runMigrations(db)).rejects.toThrow();
  expect(await state()).toEqual(before);
});

test('a request that is saved while the clean-up starts is kept', async () => {
  await usedSinceStepOne();
  const other = createDb(process.env.TEST_DATABASE_URL!);
  let cleanUp: Promise<void>;
  // The old API still runs while the new one migrates.
  await other.db.transaction(async (tx) => {
    await tx.execute(sql`insert into callback_requests (id, name, phone, email, card_id, attempt, visitor)
      values (${randomUUID()}, 'A', '0123456789', 'a@example.com', 3, 1, 'v')`);
    cleanUp = runMigrations(db);
    cleanUp.catch(() => {}); // looked at below
    await vi.waitFor(async () =>
      expect((await tx.execute(sql`select 1 from pg_locks where not granted`)).rows).not.toEqual([]));
  });
  await other.close();
  await cleanUp!;
  expect(await rows(sql`select product_id from callback_requests`))
    .toEqual([{ product_id: await idOf('rimba-new') }]);
});
