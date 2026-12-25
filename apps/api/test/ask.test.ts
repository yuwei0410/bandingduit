import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createAsk } from '../src/ask/ask';
import { AiError, createAiClient } from '../src/ask/client';
import { deleteOldUses } from '../src/ask/uses';
import type { Db } from '../src/db/client';
import { askUses, cards, passages, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { FakeAi } from './ai';
import { listen, resetTestDb, type TestApi } from './helpers';
import { madeUpProducts, seedMadeUp } from './made-up';
import { admin, demoSession, ownerSession, visitorPass } from './session';

const QUESTION = 'Which card has my private words?';
let db: Db;
let close: () => Promise<void>;
let ai: FakeAi;
let apis: TestApi[];
let logged: unknown[][];

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  ai = new FakeAi();
  apis = [];
  logged = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
  }
});
afterEach(async () => {
  vi.restoreAllMocks();
  apis.forEach((api) => api.stop());
  await close();
});

const MUTATION = `mutation ($question: String!) { r: ask(question: $question) {
  status answer sources { kind slug title } problems { field message } } }`;
async function start(client: FakeAi | undefined = ai) {
  const api = await listen(createApp(db, admin, undefined, client));
  apis.push(api);
  return async (question = QUESTION, visitor = 'visitor-1') => {
    const { data, errors } = await api.ask(MUTATION, await visitorPass(visitor), { question });
    expect(errors).toBeUndefined();
    return data.r as {
      status: string; answer: string | null; sources: object[]; problems: object[];
    };
  };
}
const uses = () => db.select().from(askUses);
const nothing = { answer: null, sources: [], problems: [] };
const refused = (field: string, message: string) =>
  ({ ...nothing, status: 'REFUSED', problems: [{ field, message }] });
const HOUR_LIMIT = refused('', 'You have asked several questions already. Please try again in an hour.');
const DAY_LIMIT =
  refused('', 'The Ask box has answered enough questions for today. Please try again tomorrow.');

test('an answer comes with its sources', async () => {
  // The card table, and every other passage it was given.
  ai.reply = async ({ passages: given }) =>
    ({ answer: 'Yes.', sources: given.map((_, position) => position) });
  const ask = await start();
  const { status, answer, sources, problems } =
    await ask('How is interest worked out when I pay only part of the bill?');
  expect({ status, answer, problems }).toEqual({ status: 'ANSWERED', answer: 'Yes.', problems: [] });
  expect(sources[0]).toEqual({ kind: 'CARD_LIST', slug: null, title: 'All cards' });
  expect(sources).toContainEqual({
    kind: 'GUIDE', slug: 'how-credit-card-interest-works', title: 'How credit card interest works',
  });
  // Several passages of one guide were used, but each source is named once.
  expect(ai.asked[0].passages).toHaveLength(7);
  expect(new Set(sources.map((source) => JSON.stringify(source))).size).toBe(sources.length);
  expect(sources.length).toBeLessThan(7);
});

test('a card is named as a source', async () => {
  ai.reply = async () => ({ answer: 'Yes.', sources: [1, 99] });
  const { sources } = await (await start())('Rimba Fuel petrol roadside assistance');
  expect(sources).toEqual([{ kind: 'CARD', slug: 'rimba-fuel', title: 'Rimba Fuel' }]);
});

test('the AI always receives the table of all cards', async () => {
  await (await start())('Something completely different');
  const [{ question, passages: given }] = ai.asked;
  expect(question).toBe('Something completely different');
  expect(given[0].title).toBe('All cards');
  expect(given[0].text.split('\n')).toHaveLength(12);
});

test('a card edited or hidden a moment ago counts at once', async () => {
  const ask = await start();
  await ask('Awan Lite and Rimba Fuel');
  expect(JSON.stringify(ai.asked[0])).toContain('Awan Lite');
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  await db.update(cards).set({ annualFeeRm: 987 }).where(eq(cards.slug, 'rimba-fuel'));
  await ask('Awan Lite and Rimba Fuel');
  const given = ai.asked[1].passages;
  expect(JSON.stringify(given)).not.toContain('Awan Lite');
  expect(given[0].text).toContain('Rimba Fuel: Rimba Demo Bank, annual fee RM 987');
  expect(given.find(({ title }) => title === 'Rimba Fuel')?.text).toContain('RM 987');
});

/** Asks as the new website does, about made-up products. */
async function startNew() {
  await db.delete(products);
  await seedMadeUp(db);
  const api = await listen(createApp(db, admin, undefined, ai));
  apis.push(api);
  return async (question = QUESTION) => {
    const { data, errors } = await api.ask(`mutation ($question: String!) { r: ask(question: $question, products: true) {
      status answer sources { kind category slug title } } }`, await visitorPass(), { question });
    expect(errors).toBeUndefined();
    return data.r as { status: string; answer: string | null; sources: object[] };
  };
}

test('sources name the product and its category', async () => {
  const ask = await startNew();
  // The tables of both categories come first, then the closest passage.
  ai.reply = async () => ({ answer: 'Yes.', sources: [0, 2, 99] });
  expect(await ask('Rimba Fuel petrol roadside assistance')).toEqual({
    status: 'ANSWERED', answer: 'Yes.', sources: [
      { kind: 'PRODUCT_LIST', category: 'cards', slug: null, title: 'All credit cards' },
      { kind: 'PRODUCT', category: 'cards', slug: 'rimba-fuel', title: 'Rimba Fuel' },
    ],
  });
  ai.reply = async ({ passages: given }) => ({ answer: 'Yes.', sources: given.map((_, position) => position) });
  const { sources } = await ask('How is interest worked out when I pay only part of the bill?');
  expect(sources).toContainEqual({
    kind: 'GUIDE', category: null, slug: 'how-credit-card-interest-works', title: 'How credit card interest works',
  });
  expect(ai.asked[0].passages[0].text.split('\n')).toHaveLength(madeUpProducts.length);
});

test('the AI receives the table of savings accounts, and its source names that list', async () => {
  const ask = await startNew();
  await db.insert(products).values({
    category: 'savings', slug: 'made-up-saver', name: 'Made-up Saver', provider: 'Ombak Demo Bank',
    summary: 'Invented for a test.', benefits: ['Savings pots'],
    details: {
      basicRate: 25, highestRate: 300, highestRateOn: 'Money in a pot', minToOpen: null, shariah: false, pidm: null,
    },
    sourceName: 'A made-up page', sourceUrl: 'https://example.com/made-up', asOf: '2026-12-01',
  });
  ai.reply = async () => ({ answer: 'Yes.', sources: [1] });
  expect((await ask('Which savings account?')).sources)
    .toEqual([{ kind: 'PRODUCT_LIST', category: 'savings', slug: null, title: 'All savings accounts' }]);
  const [cardList, savingsList] = ai.asked[0].passages;
  expect([cardList.title, savingsList.title]).toEqual(['All credit cards', 'All savings accounts']);
  expect(savingsList.text).toContain('Made-up Saver from Ombak Demo Bank.');
  // A highest rate never reaches the AI without what it takes to get it.
  expect(savingsList.text).toContain('Up to 3%. Conditions for the highest rate: Money in a pot.');
  expect(cardList.text).not.toContain('Made-up Saver');
});

test('both websites can ask in turn without indexing anything twice', async () => {
  const askNew = await startNew();
  const askOld = await start();
  await db.delete(cards).where(eq(cards.slug, 'awan-lite')); // so that each knows a card the other does not
  await askOld('Ombak Mystery and Awan Lite');
  await askNew('Ombak Mystery and Awan Lite');
  const calls = ai.indexed.length;
  await askOld('Ombak Mystery and Awan Lite');
  await askNew('Ombak Mystery and Awan Lite');
  expect(ai.indexed).toHaveLength(calls);
  expect(ai.indexed.flat().filter(({ kind }) => kind === 'guide')).toHaveLength(5);
  const [, , old, fresh] = ai.asked.map(({ passages: given }) => JSON.stringify(given));
  expect(old).not.toMatch(/Ombak Mystery|Awan Lite/);
  expect(fresh).toContain('Ombak Mystery');
  expect(fresh).toContain('Awan Lite');
});

test('a product hidden or edited a moment ago counts at once', async () => {
  const ask = await startNew();
  await ask('Awan Lite and Rimba Fuel');
  expect(JSON.stringify(ai.asked[0])).toContain('Awan Lite');
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'awan-lite'));
  await db.update(products).set({ summary: 'Now with free umbrellas.' }).where(eq(products.slug, 'rimba-fuel'));
  await ask('Awan Lite and Rimba Fuel');
  const given = ai.asked[1].passages;
  expect(JSON.stringify(given)).not.toContain('Awan Lite');
  expect(given.find(({ title }) => title === 'Rimba Fuel')?.text).toContain('free umbrellas');
});

test('a passage left by an overlapping question about a hidden card is not used', async () => {
  const ask = await start();
  await ask();
  const [old] = await db.select().from(passages).where(eq(passages.slug, 'awan-lite'));
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  // Another question, which read the card before it was hidden, saves it only now.
  ai.questionVector = async () => {
    await db.insert(passages).values(old);
    return old.embedding;
  };
  await ask();
  expect(JSON.stringify(ai.asked[1].passages)).not.toContain('Awan Lite');
});

test('a failing search does not log the numbers that stand for the question', async () => {
  ai.questionVector = async () => [0.123456, 2, 3]; // the wrong size, so the database refuses
  const api = await listen(createApp(db, admin, undefined, ai));
  apis.push(api);
  const { errors } = await api.ask(MUTATION, await visitorPass(), { question: QUESTION });
  expect(errors?.[0].extensions?.code).toBe('INTERNAL_SERVER_ERROR');
  const log = inspect(logged, { depth: 9 });
  expect(log).toContain('Searching the passages failed');
  expect(log).not.toContain('0.123456');
});

test('a browser that wakes the API is sent on to wake the AI service', async () => {
  const on = await listen(createApp(db, admin, undefined, ai));
  const off = await listen(createApp(db, admin));
  apis.push(on, off);
  const wake = (base: string) => fetch(new URL('/wake', base), { redirect: 'manual' });
  const sentOn = await wake(on.base);
  expect(sentOn.status).toBe(307);
  expect(sentOn.headers.get('location')).toBe(ai.healthUrl);
  expect(sentOn.headers.get('access-control-allow-origin')).toBe('*');
  const stays = await wake(off.base);
  expect([stays.status, await stays.json()]).toEqual([200, { ok: true }]);
});

test('an unknown answer has no sources', async () => {
  ai.reply = async () => ({ answer: null, sources: [] });
  expect(await (await start())()).toEqual({ ...nothing, status: 'UNKNOWN' });
});

test.each([
  ['', 'Please fill this in.'], [' \n ', 'Please fill this in.'],
  ['x'.repeat(301), 'Please use 300 characters or fewer.'],
])('%j is refused and uses nothing', async (question, message) => {
  expect(await (await start())(question)).toEqual(refused('question', message));
  expect(await uses()).toHaveLength(0);
});

test('the 11th question in an hour is refused', async () => {
  const ask = await start();
  await db.insert(askUses).values(Array.from({ length: 9 }, () => ({ visitor: 'visitor-1' })));
  expect((await ask()).status).toBe('ANSWERED');
  expect(await ask()).toEqual(HOUR_LIMIT);
  expect((await ask(QUESTION, 'visitor-2')).status).toBe('ANSWERED');
  await db.update(askUses).set({ createdAt: sql`now() - interval '61 minutes'` });
  expect((await ask()).status).toBe('ANSWERED');
});

test('the 101st question of the day is refused', async () => {
  const ask = await start();
  await db.insert(askUses).values(
    Array.from({ length: 99 }, (_, index) => ({ visitor: `other-${index}` })),
  );
  expect((await ask()).status).toBe('ANSWERED');
  expect(await ask()).toEqual(DAY_LIMIT);
  await db.update(askUses).set({ createdAt: sql`now() - interval '25 hours'` });
  expect((await ask()).status).toBe('ANSWERED');
});

test('twelve at the same moment give ten', async () => {
  const ask = await start();
  const answers = await Promise.all(Array.from({ length: 12 }, () => ask()));
  expect(answers.filter(({ status }) => status === 'ANSWERED')).toHaveLength(10);
  expect(await uses()).toHaveLength(10);
});

test('a sleeping AI service costs nothing', async () => {
  ai.wake = async () => { throw new AiError('did not wake up'); };
  expect(await (await start())()).toEqual({ ...nothing, status: 'WAKING' });
  expect(await uses()).toHaveLength(0);
});

test('a Gemini failure is UNAVAILABLE', async () => {
  ai.reply = async () => { throw new AiError('answered 502 (limit)'); };
  expect(await (await start())()).toEqual({ ...nothing, status: 'UNAVAILABLE' });
  expect(await uses()).toHaveLength(1);
  expect(logged).toContainEqual(['Answering a question failed:', 'answered 502 (limit)']);
});

test('a database failure is a failure of the API', async () => {
  await db.execute(sql`drop table passages`);
  const api = await listen(createApp(db, admin, undefined, ai));
  apis.push(api);
  const { errors } = await api.ask(MUTATION, await visitorPass(), { question: QUESTION });
  expect(errors?.[0].extensions?.code).toBe('INTERNAL_SERVER_ERROR');
  expect(inspect(logged, { depth: 9 })).not.toContain('private words');
});

test('the whole question ends at the deadline', async () => {
  const slow = createServer((request, response) => {
    if (request.url === '/health') response.end('{"ok":true}'); // and no answer to anything else
  });
  await new Promise<void>((resolve) => slow.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(slow.address() as AddressInfo).port}`;
  const ask = createAsk(db, createAiClient({ url, secret: 'x'.repeat(32) }), 200);
  expect(await ask('visitor-1', QUESTION)).toMatchObject({ status: 'WAKING' }); // worth another try
  expect(await uses()).toHaveLength(1); // something may have been spent
  slow.closeAllConnections();
  slow.close();
});

test('without settings it is UNAVAILABLE', async () => {
  const api = await listen(createApp(db, admin));
  apis.push(api);
  const { data } = await api.ask(MUTATION, await visitorPass(), { question: QUESTION });
  expect(data.r).toEqual({ ...nothing, status: 'UNAVAILABLE' });
  expect(await uses()).toHaveLength(0);
});

test('only the website can ask', async () => {
  const api = await listen(createApp(db, admin, undefined, ai));
  apis.push(api);
  for (const pass of [undefined, await visitorPass('v', { expires: '-1m' }),
    await visitorPass('v', { secret: 'another-secret-that-is-long-enough' }),
    await ownerSession(), await demoSession()]) {
    const { errors } = await api.ask(MUTATION, pass, { question: QUESTION });
    expect(errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
  }
  expect(ai.asked).toHaveLength(0);
});

test('the question is never logged or stored', async () => {
  const ask = await start();
  await ask();
  ai.reply = async () => { throw new AiError('answered 502 (failed)'); };
  await ask();
  ai.wake = async () => { throw new AiError('did not wake up'); };
  await ask();
  await ask('private words '.repeat(30));
  expect(ai.asked).toHaveLength(2);
  const kept = [logged, await uses(), (await db.select().from(passages)).map(({ text }) => text)];
  expect(inspect(kept, { depth: 9, maxArrayLength: null })).not.toContain('private words');
});

test('uses are forgotten after a day', async () => {
  await db.insert(askUses).values([
    { visitor: 'old', createdAt: new Date(Date.now() - 25 * 3_600_000) },
    { visitor: 'new', createdAt: new Date(Date.now() - 23 * 3_600_000) },
  ]);
  const api = await listen(createApp(db, admin));
  apis.push(api);
  await api.ask('mutation { upkeep }', await visitorPass());
  expect((await uses()).map(({ visitor }) => visitor)).toEqual(['new']);
  await deleteOldUses(db);
  expect(await uses()).toHaveLength(1);
});
