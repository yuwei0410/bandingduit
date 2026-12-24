import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { slugify } from '../src/admin/input';
import type { Db } from '../src/db/client';
import { cards, guides } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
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

const CARD = {
  name: 'Awan Demo Café 2', bankSlug: 'awan', annualFeeRm: 50, cashbackPercent: 4.35,
  hasTravelPerks: false, minAnnualIncomeRm: 24000, interestRatePercent: 17.99,
  summary: 'A new card.', perks: ['First', '  ', 'Second '], visible: true,
};
const GUIDE = { title: 'A new guide', summary: 'Short.', body: 'One.\n\nTwo.', visible: true };

const RESULT = '{ slug problems { field message } }';
const MUTATIONS = {
  createCard: `mutation ($input: CardInput!) { r: createCard(input: $input) ${RESULT} }`,
  updateCard: `mutation ($slug: String!, $input: CardInput!) { r: updateCard(slug: $slug, input: $input) ${RESULT} }`,
  createGuide: `mutation ($input: GuideInput!) { r: createGuide(input: $input) ${RESULT} }`,
  updateGuide: `mutation ($slug: String!, $input: GuideInput!) { r: updateGuide(slug: $slug, input: $input) ${RESULT} }`,
};
type Saved = { slug: string | null; problems: { field: string; message: string }[] };

async function save(name: keyof typeof MUTATIONS, input: object, slug?: string): Promise<Saved> {
  const { data, errors } = await api.ask(MUTATIONS[name], await ownerSession(), { input, slug });
  expect(errors).toBeUndefined();
  return data.r as Saved;
}
const fields = (saved: Saved) => saved.problems.map(({ field }) => field).sort();
const card = async (slug: string) => (await db.select().from(cards).where(eq(cards.slug, slug)))[0];
const guide = async (slug: string) =>
  (await db.select().from(guides).where(eq(guides.slug, slug)))[0];

test('only the owner can save', async () => {
  const before = await db.select().from(cards);
  const guidesBefore = await db.select().from(guides);
  for (const [session, code] of [
    [await demoSession(), 'FORBIDDEN'], [await strangerSession(), 'FORBIDDEN'],
    [undefined, 'UNAUTHENTICATED'],
  ] as const) {
    for (const [name, mutation] of Object.entries(MUTATIONS)) {
      const isCard = name.endsWith('Card');
      const { errors } = await api.ask(mutation, session, {
        input: isCard ? CARD : GUIDE, slug: isCard ? 'awan-lite' : 'cashback-vs-points',
      });
      expect(errors?.[0].extensions?.code, name).toBe(code);
    }
  }
  expect(await db.select().from(cards)).toEqual(before);
  expect(await db.select().from(guides)).toEqual(guidesBefore);
});

test('the owner adds a card and visitors see it, with exact rates', async () => {
  expect(await save('createCard', CARD)).toEqual({ slug: 'awan-demo-cafe-2', problems: [] });
  expect(await card('awan-demo-cafe-2')).toMatchObject({ cashbackBps: 435, interestRateBps: 1799 });
  const { data } = await api.ask(`{ card(slug: "awan-demo-cafe-2") {
    name cashbackPercent interestRatePercent perks bank { slug } } }`);
  expect(data.card).toEqual({
    name: 'Awan Demo Café 2', cashbackPercent: 4.35, interestRatePercent: 17.99,
    perks: ['First', 'Second'], bank: { slug: 'awan' },
  });
});

test('renaming keeps the web address, and hiding removes it from the site', async () => {
  const change = { ...CARD, name: 'Renamed', visible: false };
  expect(await save('updateCard', change, 'awan-lite')).toEqual({ slug: 'awan-lite', problems: [] });
  expect(await card('awan-lite')).toMatchObject({ name: 'Renamed', visible: false });
  expect((await api.ask('{ card(slug: "awan-lite") { slug } }')).data.card).toBeNull();
});

test('all mistakes are reported at once and nothing is saved', async () => {
  const saved = await save('createCard', {
    ...CARD, name: ' ', bankSlug: 'maybank', annualFeeRm: -1, cashbackPercent: 101,
    minAnnualIncomeRm: 1.5, interestRatePercent: 1.234, summary: 'x'.repeat(201), perks: [],
  });
  expect(fields(saved)).toEqual(['annualFeeRm', 'bankSlug', 'cashbackPercent',
    'interestRatePercent', 'minAnnualIncomeRm', 'name', 'perks', 'summary']);
  expect(saved.slug).toBeNull();
  expect(await db.select().from(cards)).toHaveLength(12);
});

test.each([['name', '???'], ['name', 'x'.repeat(61)], ['annualFeeRm', 100_001],
  ['minAnnualIncomeRm', 10_000_001], ['perks', Array(7).fill('a')], ['perks', ['x'.repeat(81)]]])(
  '%s refuses a bad value', async (field, value) => {
    expect(fields(await save('createCard', { ...CARD, [field]: value }))).toEqual([field]);
  });

test('two cards or guides cannot share a name, even when saved at the same moment', async () => {
  const both = await Promise.all([save('createCard', CARD), save('createCard', CARD)]);
  expect(both.map(({ slug }) => slug).sort()).toEqual(['awan-demo-cafe-2', null].sort());
  expect(both.flatMap(({ problems }) => problems))
    .toEqual([{ field: 'name', message: 'A card with this name already exists.' }]);
  await save('createGuide', GUIDE);
  expect((await save('createGuide', GUIDE)).problems)
    .toEqual([{ field: 'title', message: 'A guide with this title already exists.' }]);
});

test('an unknown card or guide is refused, not created', async () => {
  expect((await save('updateCard', CARD, 'nope')).problems)
    .toEqual([{ field: '', message: 'This card no longer exists.' }]);
  expect((await save('updateGuide', GUIDE, 'nope')).problems)
    .toEqual([{ field: '', message: 'This guide no longer exists.' }]);
  expect(await db.select().from(cards)).toHaveLength(12);
  expect(await db.select().from(guides)).toHaveLength(5);
});

test('text pasted from Word is cleaned', async () => {
  const body = '\uFEFFA\r\n\r\n \t \r\n\r\n  B\u0000  \r\nC\n';
  expect(await save('updateGuide', { ...GUIDE, body }, 'cashback-vs-points'))
    .toEqual({ slug: 'cashback-vs-points', problems: [] });
  expect((await guide('cashback-vs-points')).body).toBe('A\n\nB\nC');
});

test('the longest guide fits and a longer one is explained', async () => {
  const saved = await save('createGuide', { ...GUIDE, body: '好'.repeat(8_000) });
  expect(saved).toEqual({ slug: 'a-new-guide', problems: [] });
  expect(fields(await save('createGuide', { ...GUIDE, title: 'Other', body: 'x'.repeat(8_001) })))
    .toEqual(['body']);
});

test('edits survive a restart', async () => {
  await save('updateCard', { ...CARD, name: 'Edited', visible: false }, 'awan-lite');
  await seed(db);
  expect(await card('awan-lite')).toMatchObject({ name: 'Edited', visible: false });
});

test('web addresses are made from names', () => {
  expect(slugify('  Kad É-Dagang & Co. ')).toBe('kad-e-dagang-co');
  expect(slugify('你好')).toBe('');
  expect(slugify(`${'a'.repeat(79)} b`)).toBe('a'.repeat(79));
});
