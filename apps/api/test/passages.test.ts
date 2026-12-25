import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { CATEGORIES, categoryBySlug } from '@bandingduit/catalogue';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AiError, createAiClient, readAiConfig } from '../src/ask/client';
import { cardTable, listDocuments, productTable } from '../src/ask/documents';
import { nearestPassages, refreshPassages } from '../src/ask/passages';
import type { Db } from '../src/db/client';
import { cards, guides, passages, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { listProducts } from '../src/products/repo';
import { listCards } from '../src/repo';
import { FakeAi, vectorOf } from './ai';
import { resetTestDb } from './helpers';
import { madeUpProducts, seedMadeUp } from './made-up';

const secret = 'ai-secret-that-is-long-enough-12345';
let db: Db;
let close: () => Promise<void>;
let ai: FakeAi;
const signal = new AbortController().signal;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  ai = new FakeAi();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await close();
});

const refresh = () => refreshPassages(db, ai, signal);
async function indexedDocuments(): Promise<string[]> {
  const rows = await db.select().from(passages);
  return [...new Set(rows.map(({ kind, slug }) => `${kind}:${slug}`))].sort();
}
const sentSince = (calls: number) => ai.indexed.slice(calls).flat().map(({ slug }) => slug);

test('the first run indexes 12 cards and 5 guides', async () => {
  await refresh();
  const documents = await indexedDocuments();
  expect(documents.filter((name) => name.startsWith('card:'))).toHaveLength(12);
  expect(documents.filter((name) => name.startsWith('guide:'))).toHaveLength(5);
  expect(Math.max(...ai.indexed.map((group) => group.length))).toBe(5);
});

test('a second run asks the AI nothing', async () => {
  await refresh();
  const calls = ai.indexed.length;
  await refresh();
  expect(ai.indexed).toHaveLength(calls);
});

test('only an edited card or guide is indexed again', async () => {
  await refresh();
  const calls = ai.indexed.length;
  await db.update(cards).set({ annualFeeRm: 987 }).where(eq(cards.slug, 'awan-dining'));
  await db.update(guides).set({ title: 'New title' }).where(eq(guides.slug, 'cashback-vs-points'));
  await refresh();
  expect(sentSince(calls).sort()).toEqual(['awan-dining', 'cashback-vs-points']);
  const dining = await db.select().from(passages).where(eq(passages.slug, 'awan-dining'));
  expect(dining).toHaveLength(1);
  expect(dining[0].text).toContain('RM 987');
  expect(dining[0].text).not.toContain('RM 80');
});

test('a hidden card is gone, and back when shown', async () => {
  await refresh();
  const calls = ai.indexed.length;
  const show = (visible: boolean) =>
    db.update(cards).set({ visible }).where(eq(cards.slug, 'awan-lite'));
  await show(false);
  await refresh();
  expect(await indexedDocuments()).not.toContain('card:awan-lite');
  expect(ai.indexed).toHaveLength(calls);
  await show(true);
  await refresh();
  expect(await indexedDocuments()).toContain('card:awan-lite');
  expect(sentSince(calls)).toEqual(['awan-lite']);
});

test('a failure keeps the groups already saved', async () => {
  let group = 0;
  ai.beforeIndexing = () => {
    if (++group === 3) throw new AiError('limit');
  };
  await expect(refresh()).rejects.toThrow(AiError);
  expect(await indexedDocuments()).toHaveLength(10);
  await refresh();
  expect(sentSince(2)).toHaveLength(7);
  expect(await indexedDocuments()).toHaveLength(17);
});

test('two runs at once leave no doubles', async () => {
  // Both runs must see an empty index before either of them saves.
  let waiting = 0;
  let go: () => void;
  const both = new Promise<void>((resolve) => (go = resolve));
  ai.beforeIndexing = () => {
    if (++waiting === 2) go();
    return both;
  };
  await Promise.all([refresh(), refresh()]);
  const rows = await db.select().from(passages);
  expect(new Set(rows.map((row) => `${row.slug}:${row.position}`)).size).toBe(rows.length);
  expect(await indexedDocuments()).toHaveLength(17);
});

test('the closest passages come first', async () => {
  await refresh();
  const found = await nearestPassages(
    db, vectorOf('Rimba Fuel cashback on petrol and roadside assistance'), 3, await listDocuments(db),
  );
  expect(found).toHaveLength(3);
  expect(found[0]).toMatchObject({ kind: 'card', slug: 'rimba-fuel', title: 'Rimba Fuel' });
  expect(found[0].text).toContain('Roadside assistance');
});

test('a card as text holds every fact', async () => {
  const lounge = (await listDocuments(db)).find(({ slug }) => slug === 'rimba-explorer')!;
  expect(lounge.title).toBe('Rimba Explorer');
  for (const fact of ['Rimba Demo Bank', 'RM 500', '1%', 'Travel perks: yes', 'RM 100,000', '15%',
    'premium travel card', 'Unlimited airport lounge visits']) {
    expect(lounge.text).toContain(fact);
  }
});

test('the card table lists every visible card', async () => {
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  const lines = cardTable(await listCards(db)).split('\n');
  expect(lines).toHaveLength(11);
  expect(lines.find((line) => line.startsWith('Rimba Fuel')))
    .toBe('Rimba Fuel: Rimba Demo Bank, annual fee RM 150, cashback 8%, travel perks no, '
      + 'minimum yearly income RM 36,000, interest rate 18% a year, benefits: 8% cashback on petrol; Roadside assistance');
  expect(lines.join()).not.toContain('Awan Lite');
  // In order of income: the AI makes more mistakes with "I earn RM 30,000" in another order.
  const incomes = lines.map((line) => Number(/income RM (\d+,\d+)/.exec(line)?.[1].replace(',', '')));
  expect(incomes).toEqual([24_000, 24_000, 30_000, 30_000, 36_000, 36_000, 36_000, 48_000, 60_000, 100_000, 150_000]);
  expect(lines.filter((line) => /lounge visits/.test(line))).toHaveLength(4);
});

const productText = async (slug: string) => {
  await db.delete(products);
  await seedMadeUp(db);
  return (await listDocuments(db, true)).find((doc) => doc.kind === 'product' && doc.slug === slug)!;
};

test('a product as text holds every fact, its date and its source name', async () => {
  const fuel = await productText('rimba-fuel');
  expect(fuel).toMatchObject({ category: 'cards', title: 'Rimba Fuel' });
  for (const fact of ['Rimba Demo Bank', 'Credit cards', 'Annual fee: RM 150', 'Cashback: Up to 8%', 'Travel perks: No',
    'Minimum yearly income: RM 36,000', 'Interest a year: Up to 18%', 'Roadside assistance',
    '1 December 2026', 'A made-up page']) {
    expect(fuel.text).toContain(fact);
  }
});

test('an unknown figure is written as "not known", never as 0', async () => {
  const { text } = await productText('ombak-mystery');
  const table = productTable(categoryBySlug('cards')!, await listProducts(db, 'cards'));
  for (const written of [text, table.split('\n').find((line) => line.startsWith('Ombak Mystery'))!]) {
    expect(written).toContain('Annual fee: not known');
    expect(written).toContain('Travel perks: not known');
    expect(written).toContain('Minimum yearly income: not known');
    expect(written).toContain('What earns the highest cashback: Petrol');
    expect(written).not.toMatch(/No fee|RM 0|\b0%/);
  }
  // Without cashback nothing earns it, which is not the same as not knowing.
  expect((await productText('ombak-starter')).text).toContain('What earns the highest cashback: Does not apply');
});

test('the table lists every visible product, by income, unknown income last', async () => {
  await productText('rimba-fuel');
  await db.update(products).set({ visible: false }).where(eq(products.slug, 'awan-lite'));
  const lines = productTable(categoryBySlug('cards')!, await listProducts(db, 'cards')).split('\n');
  expect(lines).toHaveLength(madeUpProducts.length - 1);
  expect(lines.join()).not.toContain('Awan Lite');
  const incomes = lines.map((line) => Number(/income: RM (\d+,\d+)/.exec(line)?.[1].replace(',', '')));
  expect(incomes.at(-1)).toBeNaN();
  expect(incomes.slice(0, -1)).toEqual(incomes.slice(0, -1).toSorted((a, b) => a - b));
  const fuel = lines.find((line) => line.startsWith('Rimba Fuel'));
  for (const fact of ['Rimba Demo Bank', 'RM 150', '8%', 'Roadside assistance', '1 December 2026']) {
    expect(fuel).toContain(fact);
  }
});

test('the first run for products indexes products and guides, not the old cards', async () => {
  await refreshPassages(db, ai, signal, true);
  const documents = await indexedDocuments();
  const listed = (await listProducts(db))
    .filter(({ category }) => CATEGORIES.some(({ slug }) => slug === category));
  expect(documents.filter((name) => name.startsWith('product:'))).toHaveLength(listed.length);
  expect(documents.filter((name) => name.startsWith('guide:'))).toHaveLength(5);
  expect(documents.filter((name) => name.startsWith('card:'))).toEqual([]);
});

test('every savings account is part of the Ask box, with what its highest rate takes', async () => {
  const documents = await listDocuments(db, true);
  const savings = await listProducts(db, 'savings');
  const written = documents.filter(({ category }) => category === 'savings');
  expect(written.map(({ slug }) => slug).sort()).toEqual(savings.map(({ slug }) => slug).sort());
  const conditional = savings.filter(({ details }) => details.highestRateOn !== null);
  expect(conditional.length).toBeGreaterThan(0);
  for (const { slug, details } of conditional) {
    expect(written.find((doc) => doc.slug === slug)!.text)
      .toContain(`Conditions for the highest rate: ${details.highestRateOn}.`);
  }
});

/** A small server in place of the AI service. */
async function service(statuses: number[], body: unknown = {}) {
  const seen: { path?: string; authorization?: string; body: string }[] = [];
  const server: Server = createServer((request, response) => {
    let sent = '';
    request.on('data', (chunk: Buffer) => (sent += chunk.toString()));
    request.on('end', () => {
      seen.push({ path: request.url, authorization: request.headers.authorization, body: sent });
      response.writeHead(statuses.shift() ?? 200).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { client: createAiClient({ url, secret }, 5), seen, stop: () => server.close() };
}

test('wake waits for the service', async () => {
  const { client, seen, stop } = await service([502, 502], { ok: true });
  await client.wake(signal);
  expect(seen.map(({ path }) => path)).toEqual(['/health', '/health', '/health']);
  stop();
  await expect(client.wake(AbortSignal.timeout(50))).rejects.toThrow(AiError);
});

test('a loading page of the hosting company does not count as awake', async () => {
  const { client, stop } = await service([], 'Your service is starting');
  await expect(client.wake(AbortSignal.timeout(100)))
    .rejects.toThrow('The AI service did not wake up in time (last answer: 200)');
  stop();
});

test('the secret and the question are sent', async () => {
  const { client, seen, stop } = await service([], { answer: 'Yes.', sources: [0] });
  const given = [{ title: 'A', text: 'B' }];
  expect(await client.answer('Which?', given, signal)).toEqual({ answer: 'Yes.', sources: [0] });
  expect(seen[0]).toMatchObject({ path: '/answer', authorization: `Bearer ${secret}` });
  expect(JSON.parse(seen[0].body)).toEqual({ question: 'Which?', passages: given });
  stop();
});

test('errors say what happened and never repeat the question', async () => {
  const limit = await service([502], { error: 'limit' });
  await expect(limit.client.questionVector('x', signal))
    .rejects.toThrow('The AI service answered 502 (limit)');
  limit.stop();
  const odd = await service([500, 200, 200], { error: 'private words' });
  const failures = [
    odd.client.questionVector('private words', signal),
    odd.client.answer('private words', [], signal),
    odd.client.passages([], signal),
  ];
  for (const failure of failures) {
    const error = await failure.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AiError);
    expect(inspect(error)).not.toContain('private');
  }
  odd.stop();
});

test('fewer documents back than were sent is a failure', async () => {
  const { client, stop } = await service([], { documents: [] });
  const docs = (await listDocuments(db)).slice(0, 2);
  await expect(client.passages(docs, signal)).rejects.toThrow(AiError);
  stop();
});

test('AI settings are checked and never printed', () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const read = (AI_URL?: string, AI_SECRET?: string) =>
    readAiConfig({ AI_URL, AI_SECRET });
  expect(read('https://ai.example.com/', secret)).toEqual({ url: 'https://ai.example.com', secret });
  expect(read('http://ai:8000', secret)).toEqual({ url: 'http://ai:8000', secret });
  expect(log).not.toHaveBeenCalled();
  for (const url of [undefined, '', 'nonsense', 'http://ai.example.com', 'ftp://ai']) {
    expect(read(url, secret)).toBeUndefined();
  }
  expect(read('https://ai.example.com', 'too-short')).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(6);
  const printed = JSON.stringify(log.mock.calls);
  for (const value of [secret, 'too-short', 'example.com']) expect(printed).not.toContain(value);
});
