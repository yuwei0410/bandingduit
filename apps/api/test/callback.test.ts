import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Db } from '../src/db/client';
import { callbackRequests, cards, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
import { seedMadeUp } from './made-up';
import { admin, ownerSession, visitorPass } from './session';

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

const MUTATION = `mutation ($input: CallbackInput!) {
  r: requestCallback(input: $input) { saved problems { field message } } }`;
const form = (changes: object = {}) => ({
  id: randomUUID(), name: 'Aisyah Test', phone: '012-345 6789', email: 'aisyah@example.com',
  cardSlug: 'awan-lite', attempt: 1, ...changes,
});
const ask = async (input: object, visitor = 'visitor-1') =>
  api.ask(MUTATION, await visitorPass(visitor), { input });

interface Result { saved: boolean; problems: { field: string; message: string }[] }
async function send(changes: object = {}, visitor?: string): Promise<Result> {
  const { data, errors } = await ask(form(changes), visitor);
  expect(errors).toBeUndefined();
  return data.r as Result;
}
const rows = () => db.select().from(callbackRequests);

const SAVED = { saved: true, problems: [] };
const refused = (field: string, message: string) => ({ saved: false, problems: [{ field, message }] });
const HOUR_LIMIT = refused('', 'You have sent several requests already. Please try again in an hour.');
const DAY_LIMIT =
  refused('', 'This demo has received enough requests for today. Please try again tomorrow.');

test('a request is saved', async () => {
  const input = form({ name: '  Aisyah   Test ', email: ' aisyah@example.com ' });
  expect((await ask(input)).data.r).toEqual(SAVED);
  const [card] = await db.select().from(cards).where(eq(cards.slug, 'awan-lite'));
  expect(await rows()).toEqual([{
    id: input.id, name: 'Aisyah Test', phone: '0123456789', email: 'aisyah@example.com',
    cardId: card.id, productId: null, visitor: 'visitor-1', attempt: 1, createdAt: expect.any(Date), announcedAt: null,
  }]);
});

test.each([
  ['012-345 6789', '0123456789'], ['+60 12-345 6789', '0123456789'],
  ['60123456789', '0123456789'], ['+60 (0)12 345 6789', '0123456789'],
  ['012.345.6789', '0123456789'], ['0060123456789', '0123456789'],
  // Copied from a phone's contacts, with invisible marks around it.
  ['\u202a+60 12-345 6789\u202c', '0123456789'], ['011-1234 5678', '01112345678'],
])('the phone number %s is understood', async (phone, stored) => {
  expect(await send({ phone })).toEqual(SAVED);
  expect((await rows())[0].phone).toBe(stored);
});

test.each(['', '12345', '03-1234 5678', '+65 9123 4567', '012345678901', 'none'])(
  'the phone number "%s" is refused', async (phone) => {
    expect(await send({ phone }))
      .toEqual(refused('phone', 'Enter a Malaysian mobile number, such as 012-345 6789.'));
  });

test('all mistakes are reported at once', async () => {
  const { saved, problems } = await send({
    name: ' ', phone: '1', email: 'not an address', cardSlug: 'nope',
  });
  expect(saved).toBe(false);
  expect(Object.fromEntries(problems.map(({ field, message }) => [field, message]))).toEqual({
    name: 'Please fill this in.',
    phone: 'Enter a Malaysian mobile number, such as 012-345 6789.',
    email: 'Enter an email address, such as name@example.com.',
    cardSlug: 'This card is no longer offered. Please choose another.',
  });
  expect(await rows()).toEqual([]);
});

test('too long details and a broken form ID are refused', async () => {
  expect(await send({ name: 'x'.repeat(81) }))
    .toEqual(refused('name', 'Please use 80 characters or fewer.'));
  expect(await send({ email: `${'x'.repeat(60)}@${'example.'.repeat(30)}com` }))
    .toEqual(refused('email', 'Enter an email address, such as name@example.com.'));
  expect(await send({ id: '7' })).toEqual(refused('', 'Please reload the page and try again.'));
});

test('an email address copied with invisible marks is understood', async () => {
  expect(await send({ email: '\u202aaisyah@example.com\u202c' })).toEqual(SAVED);
  expect((await rows())[0].email).toBe('aisyah@example.com');
});

test('a hidden card cannot be chosen, and that is said', async () => {
  expect(await send({ cardSlug: '' })).toEqual(refused('cardSlug', 'Choose a card from the list.'));
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  expect(await send())
    .toEqual(refused('cardSlug', 'This card is no longer offered. Please choose another.'));
});

const product = async (slug: string) => (await db.select().from(products).where(eq(products.slug, slug)))[0];
const about = (productSlug: string) => ({ productSlug, cardSlug: undefined });

test('a request about a product is saved', async () => {
  expect(await send(about('pb-quantum-visa'))).toEqual(SAVED);
  expect(await rows()).toMatchObject([{ productId: (await product('pb-quantum-visa')).id, cardId: null }]);
});

test('a request from the old website also points at the product, once it has moved', async () => {
  await seedMadeUp(db);
  // The move hides the made-up products, while the old website still offers their cards.
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'awan-lite'));
  expect(await send()).toEqual(SAVED);
  const [card] = await db.select().from(cards).where(eq(cards.slug, 'awan-lite'));
  expect(await rows()).toMatchObject([{ productId: (await product('awan-lite')).id, cardId: card.id }]);
});

test('a hidden, unknown or missing product is refused, and that is said', async () => {
  const gone = refused('productSlug', 'This product is no longer offered. Please choose another.');
  const missing = refused('productSlug', 'Choose a product from the list.');
  expect(await send(about('nope'))).toEqual(gone);
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'pb-quantum-visa'));
  expect(await send(about('pb-quantum-visa'))).toEqual(gone);
  expect(await send(about(''))).toEqual(missing);
  expect(await send({ cardSlug: undefined })).toEqual(missing);
  expect((await send({ ...about('nope'), phone: '1' })).problems.map(({ field }) => field))
    .toEqual(['phone', 'productSlug']);
  expect(await rows()).toEqual([]);
});

test('a corrected request can be about another product', async () => {
  const id = randomUUID();
  await send({ id });
  expect(await send({ ...about('hlb-wise'), id, attempt: 2 })).toEqual(SAVED);
  expect(await rows()).toMatchObject([{ productId: (await product('hlb-wise')).id, cardId: null }]);
});

test('sending the same form again updates it, even at the limit', async () => {
  const id = randomUUID();
  await send({ id });
  for (let i = 0; i < 4; i++) await send();
  expect(await send({
    id, email: 'corrected@example.com', cardSlug: 'awan-miles', attempt: 2,
  })).toEqual(SAVED);
  expect(await rows()).toHaveLength(5);
  const [row] = await db.select().from(callbackRequests).where(eq(callbackRequests.id, id));
  const [card] = await db.select().from(cards).where(eq(cards.slug, 'awan-miles'));
  expect(row).toMatchObject({ email: 'corrected@example.com', cardId: card.id });
});

test('an older copy that arrives late does not undo a correction', async () => {
  const id = randomUUID();
  await send({ id, email: 'corrected@example.com', attempt: 2 });
  expect(await send({ id, email: 'wrong@example.com', attempt: 1 })).toEqual(SAVED);
  expect(await rows()).toMatchObject([{ email: 'corrected@example.com' }]);
  await send({ id, email: 'third@example.com', attempt: 3 });
  expect(await rows()).toMatchObject([{ email: 'third@example.com' }]);
});

test('the sixth request in an hour is refused', async () => {
  for (let i = 0; i < 5; i++) expect(await send()).toEqual(SAVED);
  expect(await send()).toEqual(HOUR_LIMIT);
  expect(await send({}, 'visitor-2')).toEqual(SAVED);
  await db.update(callbackRequests).set({ createdAt: sql`now() - interval '61 minutes'` });
  expect(await send()).toEqual(SAVED);
});

test('ten requests at the same moment still give five', async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => send()));
  expect(results.filter(({ saved }) => saved)).toHaveLength(5);
  expect(await rows()).toHaveLength(5);
});

test('the 51st request of the day is refused', async () => {
  const [{ id: cardId }] = await db.select().from(cards).limit(1);
  await db.insert(callbackRequests).values(Array.from({ length: 50 }, (_, i) => ({
    id: randomUUID(), name: 'A', phone: '0123456789', email: 'a@example.com', cardId, attempt: 1,
    visitor: `other-${i}`, createdAt: new Date(Date.now() - 23 * 60 * 60 * 1000),
  })));
  expect(await send()).toEqual(DAY_LIMIT);
  await db.update(callbackRequests).set({ createdAt: sql`now() - interval '25 hours'` });
  expect(await send()).toEqual(SAVED);
});

test('only the website can send requests', async () => {
  for (const pass of [
    undefined, await visitorPass('v', { expires: '-1m' }), await visitorPass('v', { expires: null }),
    await visitorPass('v', { secret: 'x'.repeat(40) }), await visitorPass(''), await ownerSession(),
  ]) {
    const { errors } = await api.ask(MUTATION, pass, { input: form() });
    expect(errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
  }
  expect(await rows()).toEqual([]);
});

test('a visitor pass opens no admin door, whatever name is in it', async () => {
  for (const pass of [await visitorPass(), await visitorPass(admin.ownerIds[0])]) {
    const { errors } = await api.ask('{ adminCards { visible } }', pass);
    expect(errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
  }
});

test('a failing database never logs personal details', async () => {
  // Postgres and Drizzle both repeat the refused row in their error.
  await db.execute(sql`alter table callback_requests add check (name <> 'Aisyah Test')`);
  const logged: unknown[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
  }
  const { errors } = await ask(form());
  expect(errors?.[0]).toMatchObject({ message: 'Unexpected error.' });
  const log = inspect(logged, { depth: 20, showHidden: true });
  for (const secret of ['0123456789', 'aisyah@example.com', 'Aisyah Test']) {
    expect(log).not.toContain(secret);
  }
  expect(log).toContain('23514'); // the Postgres code for a refused row, enough to find the cause
});
