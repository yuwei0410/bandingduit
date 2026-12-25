import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Db } from '../src/db/client';
import { callbackRequests, cards, contactReveals, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
import { admin, demoSession, ownerSession, strangerSession, visitorPass } from './session';

let db: Db;
let close: () => Promise<void>;
let api: TestApi;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  api = await listen(createApp(db, admin));
});

afterEach(async () => {
  vi.restoreAllMocks();
  api.stop();
  await close();
});

const LIST = `{ callbackRequests {
  id name maskedPhone maskedEmail cardName createdAt announced reveals { login at } } }`;
const REVEAL = 'mutation ($id: ID!) { revealContact(id: $id) { phone email } }';
const DAY = 24 * 60 * 60 * 1000;

/** Puts a request in the database as if it was sent some days ago. */
async function add(name = 'Real Visitor', daysAgo = 0): Promise<string> {
  const id = randomUUID();
  const [{ id: cardId }] = await db.select().from(cards).where(sql`slug = 'awan-lite'`);
  await db.insert(callbackRequests).values({
    id, name, phone: '0123456789', email: 'visitor@example.com', cardId, visitor: 'v',
    attempt: 1, createdAt: new Date(Date.now() - daysAgo * DAY),
  });
  return id;
}
const reveal = async (id: string, session?: string) =>
  api.ask(REVEAL, session ?? (await ownerSession()), { id });
interface Listed {
  id: string;
  name: string;
  maskedPhone: string;
  maskedEmail: string;
  cardName: string;
  createdAt: string;
  announced: boolean;
  reveals: { login: string; at: string }[];
}
const list = async (session?: string) =>
  (await api.ask(LIST, session ?? (await ownerSession()))).data.callbackRequests as Listed[];

test('the owner sees requests masked, newest first', async () => {
  const older = await add('Older', 2);
  const newer = await add('Newer', 1);
  const answer = await api.ask(LIST, await ownerSession());
  const requests = answer.data.callbackRequests as Listed[];
  expect(requests).toMatchObject([
    { id: newer, name: 'Newer' },
    {
      id: older, name: 'Older', maskedPhone: '01X-XXX 6789', maskedEmail: 'v***@example.com',
      cardName: 'Awan Lite', announced: false, reveals: [],
    },
  ]);
  expect(Date.now() - Date.parse(requests[0].createdAt)).toBeGreaterThan(DAY - 1);
  expect(JSON.stringify(answer)).not.toMatch(/0123456789|012-345|visitor@/);
});

test('requests about a product and about a card are both listed and revealed', async () => {
  const card = await add('Card only', 1); // as the old API saves them during the switch
  const [{ id: productId }] = await db.select().from(products).where(sql`slug = 'hlb-wise'`);
  const product = await add('Product', 0);
  await db.update(callbackRequests).set({ productId, cardId: null }).where(sql`id = ${product}`);
  // Hiding a product must not lose the requests about it.
  await db.update(products).set({ visible: false });
  const { data } = await api.ask('{ callbackRequests { id productName cardName } }', await ownerSession());
  expect(data.callbackRequests).toEqual([
    { id: product, productName: 'HLB WISE', cardName: 'HLB WISE' },
    { id: card, productName: 'Awan Lite', cardName: 'Awan Lite' },
  ]);
  for (const id of [product, card]) {
    expect((await reveal(id)).data.revealContact).toMatchObject({ email: 'visitor@example.com' });
  }
  const samples = await api.ask('{ callbackRequests { productName cardName } }', await demoSession());
  expect(samples.data.callbackRequests[0])
    .toEqual({ productName: 'Maybank 2 Gold', cardName: 'Maybank 2 Gold' });
});

test('the name is that of the card when the request has one', async () => {
  // The old website still renames cards, and the old API changes only the card of a request.
  const id = await add();
  const [{ id: productId }] = await db.select().from(products).where(sql`slug = 'hlb-wise'`);
  await db.update(callbackRequests).set({ productId }).where(sql`id = ${id}`);
  await db.update(cards).set({ name: 'Awan Renamed' }).where(sql`slug = 'awan-lite'`);
  const { data } = await api.ask('{ callbackRequests { productName } }', await ownerSession());
  expect(data.callbackRequests).toEqual([{ productName: 'Awan Renamed' }]);
});

test('the list stops at the newest 100', async () => {
  const [{ id: cardId }] = await db.select().from(cards).limit(1);
  await db.insert(callbackRequests).values(Array.from({ length: 101 }, (_, i) => ({
    id: randomUUID(), name: `Number ${i}`, phone: '0123456789', email: 'v@example.com', cardId,
    visitor: 'v', attempt: 1, createdAt: new Date(Date.now() - i * 60_000),
  })));
  const names = (await list()).map(({ name }) => name);
  expect(names).toHaveLength(100);
  expect(names[0]).toBe('Number 0');
  expect(names).not.toContain('Number 100');
});

test('the demo sees 3 masked samples and nothing of a visitor', async () => {
  await add();
  const samples = await list(await demoSession());
  expect(samples.map(({ name }) => name)).toEqual(['Aisyah Demo', 'Wei Ming Demo', 'Kavitha Demo']);
  // Real products: the made-up ones stay hidden from everyone who only looks.
  expect(samples.map(({ cardName }) => cardName))
    .toEqual(['Maybank 2 Gold', 'PB Quantum Visa', 'CIMB Travel Platinum']);
  for (const sample of samples) {
    expect(sample.maskedPhone).toMatch(/^01X-XXXX? \d{4}$/);
    expect(sample.maskedEmail).toMatch(/^[a-z]\*{3}@example\.com$/);
    const age = Date.now() - Date.parse(sample.createdAt);
    expect(age).toBeGreaterThan(0);
    expect(age).toBeLessThan(30 * DAY);
  }
  expect(samples.map(({ announced }) => announced)).toContain(true);
  expect(samples.flatMap(({ reveals }) => reveals)).toMatchObject([{ login: 'demo-owner' }]);
  expect(JSON.stringify(samples)).not.toContain('Real Visitor');
});

test('visitors and strangers see and reveal nothing', async () => {
  const id = await add();
  for (const [session, code] of [
    [undefined, 'UNAUTHENTICATED'], [await visitorPass(), 'UNAUTHENTICATED'],
    [await strangerSession(), 'FORBIDDEN'],
  ] as const) {
    for (const query of [LIST, REVEAL]) {
      const variables = query === REVEAL ? { id } : undefined;
      const { errors } = await api.ask(query, session, variables);
      expect(errors?.[0].extensions?.code).toBe(code);
    }
  }
  expect(await db.select().from(contactReveals)).toEqual([]);
});

test('every reveal returns the details and is recorded', async () => {
  const id = await add();
  for (let times = 1; times <= 2; times++) {
    expect((await reveal(id)).data.revealContact)
      .toEqual({ phone: '012-345 6789', email: 'visitor@example.com' });
    const [{ reveals }] = await list();
    expect(reveals).toHaveLength(times);
    expect(reveals[0].login).toBe('yuwei0410');
    expect(Date.now() - Date.parse(reveals[0].at)).toBeLessThan(60_000);
  }
});

test('the demo cannot reveal anything, not even a sample', async () => {
  const session = await demoSession();
  const [sample] = await list(session);
  for (const id of [await add(), sample.id]) {
    expect((await reveal(id, session)).errors?.[0].extensions?.code).toBe('FORBIDDEN');
  }
  expect(await db.select().from(contactReveals)).toEqual([]);
});

test('an unknown request reveals nothing and records nothing', async () => {
  for (const id of [randomUUID(), 'not-an-id']) {
    expect(await reveal(id)).toEqual({ data: { revealContact: null } });
  }
  expect(await db.select().from(contactReveals)).toEqual([]);
});

test('nothing is revealed when the record cannot be written', async () => {
  const id = await add();
  await db.execute(sql`alter table contact_reveals add check (login = 'nobody')`);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const answer = await reveal(id);
  expect(answer.errors?.[0].message).toBe('Unexpected error.');
  expect(JSON.stringify(answer)).not.toMatch(/345|visitor@/);
  expect(log).toHaveBeenCalled();
});

test('after 30 days a request cannot be seen, and upkeep deletes it but not its reveals', async () => {
  const old = await add('Old', 31);
  const recent = await add('Recent', 29);
  expect(await list()).toMatchObject([{ id: recent }]);
  expect((await reveal(old)).data.revealContact).toBeNull();

  await db.insert(contactReveals).values({ requestId: old, login: 'yuwei0410' });
  expect((await api.ask('mutation { upkeep }', await visitorPass())).data).toEqual({ upkeep: true });
  expect((await db.select().from(callbackRequests)).map(({ id }) => id)).toEqual([recent]);
  expect(await db.select().from(contactReveals)).toMatchObject([{ requestId: old }]);
});

test('only the website can ask for upkeep', async () => {
  const { errors } = await api.ask('mutation { upkeep }');
  expect(errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
});
