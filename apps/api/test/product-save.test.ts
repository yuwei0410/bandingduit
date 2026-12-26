import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Db } from '../src/db/client';
import { products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { seedProducts } from '../src/db/seed-products';
import { productInput } from '../src/products/input';
import { selectProducts } from '../src/products/repo';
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
  vi.useRealTimers();
  api.stop();
  await close();
});

const EXISTING = 'pb-quantum-visa';
const PRODUCT = {
  provider: 'Awan Demo Bank', name: 'Awan Demo Café 2', summary: 'A new card.', benefits: ['First', '  ', 'Second '],
  details: {
    annualFee: 'RM 2.50', cashback: '4.35', cashbackOn: ' Petrol  only ', travelPerks: 'no', minIncome: '36,000',
    interest: '17.99%',
  },
  sourceName: 'Awan, price list', sourceUrl: 'https://awan.example/cards?a=1#fees', asOf: '2026-12-01', visible: true,
};

const RESULT = '{ slug problems { field message } }';
const MUTATIONS = {
  createProduct: `mutation ($category: String!, $input: ProductInput!) {
    r: createProduct(category: $category, input: $input) ${RESULT} }`,
  updateProduct: `mutation ($slug: String!, $input: ProductInput!) {
    r: updateProduct(slug: $slug, input: $input) ${RESULT} }`,
};
type Saved = { slug: string | null; problems: { field: string; message: string }[] };

async function save(name: keyof typeof MUTATIONS, input: object, slug?: string): Promise<Saved> {
  const { data, errors } = await api.ask(MUTATIONS[name], await ownerSession(), { category: 'cards', input, slug });
  expect(errors).toBeUndefined();
  return data.r as Saved;
}
const fields = (saved: Saved) => saved.problems.map(({ field }) => field).sort();
const all = () => selectProducts(db, { hiddenToo: true });
const stored = async (slug: string) => (await selectProducts(db, { slug, hiddenToo: true }))[0];

test('only the owner can save', async () => {
  const before = await all();
  for (const [session, code] of [
    [await demoSession(), 'FORBIDDEN'], [await strangerSession(), 'FORBIDDEN'], [undefined, 'UNAUTHENTICATED'],
  ] as const) {
    for (const [name, mutation] of Object.entries(MUTATIONS)) {
      const { errors } = await api.ask(mutation, session, { category: 'cards', slug: EXISTING, input: PRODUCT });
      expect(errors?.[0].extensions?.code, name).toBe(code);
    }
  }
  expect(await all()).toEqual(before);
});

test('owner and demo see hidden products, others see none of it', async () => {
  await db.update(products).set({ visible: false });
  const question = `{ adminProducts { visible product { slug } } adminProduct(slug: "${EXISTING}") {
    visible product { name details } } missing: adminProduct(slug: "nope") { visible } }`;
  for (const session of [await ownerSession(), await demoSession()]) {
    const { data } = await api.ask(question, session);
    expect(data.adminProducts).toHaveLength(seedProducts.length);
    expect(data.adminProducts).toContainEqual({ visible: false, product: { slug: EXISTING } });
    const { name, details } = seedProducts.find(({ slug }) => slug === EXISTING)!;
    expect(data.adminProduct).toEqual({ visible: false, product: { name, details } });
    expect(data.missing).toBeNull();
  }
  for (const query of ['{ adminProducts { visible } }', `{ adminProduct(slug: "${EXISTING}") { visible } }`]) {
    expect((await api.ask(query)).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
    expect((await api.ask(query, await strangerSession())).errors?.[0].extensions?.code).toBe('FORBIDDEN');
  }
});

test('the owner adds a product and visitors see it, with exact values', async () => {
  expect(await save('createProduct', PRODUCT)).toEqual({ slug: 'awan-demo-cafe-2', problems: [] });
  const { data } = await api.ask(`{ product(category: "cards", slug: "awan-demo-cafe-2") {
    category provider name summary benefits details sourceName sourceUrl asOf } }`);
  const { provider, name, summary, sourceName, sourceUrl, asOf } = PRODUCT;
  expect(data.product).toEqual({
    provider, name, summary, sourceName, sourceUrl, asOf, category: 'cards', benefits: ['First', 'Second'],
    details: {
      annualFee: 250, cashback: 435, cashbackOn: 'Petrol only', travelPerks: false, minIncome: 3_600_000, interest: 1799,
    },
  });
});

test('the owner can save a savings account as typed', async () => {
  const input = {
    ...PRODUCT, name: 'Awan Demo Saver',
    details: {
      basicRate: '2.05', highestRate: '4', highestRateOn: 'Money in a pocket', minToOpen: 'RM 20',
      shariah: 'yes', pidm: 'yes',
    },
  };
  const { data, errors } = await api.ask(MUTATIONS.createProduct, await ownerSession(), { category: 'savings', input });
  expect(errors).toBeUndefined();
  expect(data.r).toEqual({ slug: 'awan-demo-saver', problems: [] });
  expect((await stored('awan-demo-saver')).product).toMatchObject({
    category: 'savings',
    details: {
      basicRate: 205, highestRate: 400, highestRateOn: 'Money in a pocket', minToOpen: 2000,
      shariah: true, pidm: true,
    },
  });
});

test('the owner can save an investment provider as typed', async () => {
  const input = {
    ...PRODUCT, name: 'Awan Demo Robo',
    details: {
      type: 'Robo-advisor', minToStart: 'RM 100', managementFee: '0.5% a year', markets: 'Funds',
      shariahManaged: 'yes', shariahOptions: 'All portfolios',
    },
  };
  const { data, errors } = await api.ask(MUTATIONS.createProduct, await ownerSession(),
    { category: 'investments', input });
  expect(errors).toBeUndefined();
  expect(data.r).toEqual({ slug: 'awan-demo-robo', problems: [] });
  expect((await stored('awan-demo-robo')).product).toMatchObject({
    category: 'investments',
    details: {
      type: 'Robo-advisor', minToStart: 10_000, malaysiaFee: null, usFee: null, managementFee: '0.5% a year',
      markets: 'Funds', shariahManaged: true, shariahOptions: 'All portfolios',
    },
  });
});

test('the owner can save a personal loan as typed', async () => {
  const input = {
    ...PRODUCT, name: 'Awan Demo Loan',
    details: {
      rateFrom: '6.45', rateTo: '14.68%', rateOn: 'By profile', amountFrom: 'RM 500', amountTo: '150,000',
      monthsFrom: '6', monthsTo: '60', minIncome: '18000', shariah: 'no',
    },
  };
  const { data, errors } = await api.ask(MUTATIONS.createProduct, await ownerSession(), { category: 'loans', input });
  expect(errors).toBeUndefined();
  expect(data.r).toEqual({ slug: 'awan-demo-loan', problems: [] });
  expect((await stored('awan-demo-loan')).product).toMatchObject({
    category: 'loans',
    details: {
      rateFrom: 645, rateTo: 1468, rateOn: 'By profile', amountFrom: 50_000, amountTo: 15_000_000,
      monthsFrom: 6, monthsTo: 60, minIncome: 1_800_000, shariah: false,
    },
  });
});

test('an empty or missing detail is stored as not known', async () => {
  await save('createProduct', { ...PRODUCT, details: { annualFee: '', cashback: '0' } });
  expect((await stored('awan-demo-cafe-2')).product.details).toEqual({
    annualFee: null, cashback: 0, cashbackOn: null, travelPerks: null, minIncome: null, interest: null,
  });
});

test('renaming keeps the web address and category, and hiding removes it from the site', async () => {
  expect(await save('updateProduct', { ...PRODUCT, name: 'Renamed', visible: false }, EXISTING))
    .toEqual({ slug: EXISTING, problems: [] });
  expect(await stored(EXISTING)).toMatchObject({ visible: false, product: { name: 'Renamed', category: 'cards' } });
  const { data } = await api.ask(`{ product(category: "cards", slug: "${EXISTING}") { slug } }`);
  expect(data.product).toBeNull();
});

test('edits survive a restart', async () => {
  await save('updateProduct', { ...PRODUCT, name: 'Edited', visible: false }, EXISTING);
  await seed(db);
  expect(await stored(EXISTING)).toMatchObject({ visible: false, product: { name: 'Edited' } });
  expect(await all()).toHaveLength(seedProducts.length);
});

test('all mistakes are reported at once and nothing is saved', async () => {
  const saved = await save('createProduct', {
    ...PRODUCT, provider: '', name: ' ', summary: 'x'.repeat(201), benefits: [], sourceName: 'x'.repeat(121),
    sourceUrl: 'x', asOf: 'x',
    details: {
      annualFee: '-1', cashback: '101', cashbackOn: 'x'.repeat(161), travelPerks: 'maybe', minIncome: '1,20',
      interest: '1.234',
    },
  });
  expect(fields(saved)).toEqual(['annualFee', 'asOf', 'benefits', 'cashback', 'cashbackOn', 'interest', 'minIncome',
    'name', 'provider', 'sourceName', 'sourceUrl', 'summary', 'travelPerks']);
  expect(saved.slug).toBeNull();
  expect(await all()).toHaveLength(seedProducts.length);
});

test.each([['name', '???'], ['name', 'x'.repeat(61)], ['provider', 'x'.repeat(61)], ['benefits', Array(7).fill('a')],
  ['benefits', ['x'.repeat(81)]], ['details', { annualFee: 5 }], ['details', 'text'], ['details', null]])(
  '%s refuses a bad value', async (field, value) => {
    const { data, errors } = await api.ask(MUTATIONS.createProduct, await ownerSession(),
      { category: 'cards', input: { ...PRODUCT, [field]: value } });
    if (value === null) expect(errors?.[0].message).toContain('details');
    else expect(fields(data.r as Saved)).toEqual([field]);
    expect(await all()).toHaveLength(seedProducts.length);
  });

test.each(['http://bank.example', 'javascript:alert(1)', 'bank.example', '', 'https://', 'https:bank.example',
  `https://x.example/${'x'.repeat(500)}`])('the source link "%s" is refused', async (sourceUrl) => {
  expect(fields(await save('createProduct', { ...PRODUCT, sourceUrl }))).toEqual(['sourceUrl']);
});

test.each(['', '2026-02-30', '25/12/2026', '2999-01-01', '0000-01-01'])('the date "%s" is refused', async (asOf) => {
  expect(fields(await save('createProduct', { ...PRODUCT, asOf }))).toEqual(['asOf']);
});

test('the messages say what to do', async () => {
  const { problems } = await save('createProduct', { ...PRODUCT, sourceUrl: 'http://a.example', asOf: '2999-01-01' });
  expect(problems).toEqual([
    { field: 'sourceUrl', message: 'Enter a link that starts with https://.' },
    { field: 'asOf', message: 'Enter a date that is not in the future.' },
  ]);
});

test('today is today in Malaysia', () => {
  const accepts = (asOf: string) => productInput.safeParse({ ...PRODUCT, asOf }).success;
  vi.useFakeTimers({ now: new Date('2026-12-31T15:59:00Z') }); // 23:59 there
  expect([accepts('2026-12-31'), accepts('2027-01-01')]).toEqual([true, false]);
  vi.setSystemTime(new Date('2026-12-31T16:00:00Z')); // midnight there
  expect([accepts('2027-01-01'), accepts('2027-01-02')]).toEqual([true, false]);
});

test('two products cannot share a name, even when saved at the same moment', async () => {
  const both = await Promise.all([save('createProduct', PRODUCT), save('createProduct', PRODUCT)]);
  expect(both.map(({ slug }) => slug).sort()).toEqual(['awan-demo-cafe-2', null].sort());
  expect(both.flatMap(({ problems }) => problems))
    .toEqual([{ field: 'name', message: 'A product with this name already exists.' }]);
});

test('an unknown product or category is refused, not created', async () => {
  expect((await save('updateProduct', PRODUCT, 'nope')).problems)
    .toEqual([{ field: '', message: 'This product no longer exists.' }]);
  const { errors } = await api.ask(MUTATIONS.createProduct, await ownerSession(), { category: 'nope', input: PRODUCT });
  expect(errors?.[0]).toMatchObject({ message: 'There is no such category.', extensions: { code: 'BAD_USER_INPUT' } });
  expect(await all()).toHaveLength(seedProducts.length);
});
