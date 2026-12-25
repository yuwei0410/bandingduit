import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';
import { resetTestDb } from './helpers';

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

test('made-up cards become hidden products, and requests keep theirs', async () => {
  await oldContent();
  const id = await addRequest(1);
  await runMigrations(db);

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
