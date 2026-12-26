import { CATEGORIES, categoryBySlug, readDetails } from '@bandingduit/catalogue';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { saveGuide, saveProduct } from '../src/app/admin/actions';
import NewProductPage from '../src/app/admin/new-product/[category]/page';
import AdminPage from '../src/app/admin/page';
import EditProductPage, { generateMetadata } from '../src/app/admin/products/[slug]/page';
import RequestsPage from '../src/app/admin/requests/page';
import { adminRequest, NotAllowedError, SignedOutError } from '../src/lib/admin-api';
import { ApiError } from '../src/lib/ask-api';
import { NO_STATE } from '../src/lib/form-state';
import type { Product } from '../src/lib/types';
import { madeUp, madeUpProvider, providers } from './fixtures';

const revalidateTag = vi.hoisted(() => vi.fn());
const cookie = vi.hoisted((): { value?: string } => ({ value: 'token-1' }));
vi.mock('next/cache', () => ({ revalidateTag }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined) }),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error('not found');
  },
}));

const api = vi.fn<typeof fetch>();
const down = () => new Response('', { status: 502 });
const refusal = (code: string) =>
  Response.json({ data: null, errors: [{ message: 'no', extensions: { code } }] });
const viewer = () => Response.json({ data: { viewer: { role: 'OWNER' } } });
const result = (slug: string | null, problems: object[] = []) =>
  Response.json({ data: { result: { slug, problems } } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', api);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
  cookie.value = 'token-1';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  api.mockReset();
  revalidateTag.mockReset();
});

/** Answers the wake-up question and the save separately, and counts them. */
function answer(save: () => Response, wake: () => Response = viewer) {
  api.mockImplementation(async (_url, init) =>
    (init!.body as string).includes('mutation') ? save() : wake());
}
const sent = (kind: 'mutation' | 'viewer') =>
  api.mock.calls.map(([, init]) => JSON.parse(init!.body as string))
    .filter(({ query }) => (query as string).includes('mutation') === (kind === 'mutation'));

async function settle<T>(work: Promise<T>) {
  const settled = work.then((value) => ({ value, error: undefined }),
    (error: Error) => ({ value: undefined, error }));
  await vi.runAllTimersAsync();
  return settled;
}

const CARD = {
  name: 'New card', provider: 'Demo Bank', summary: 'Short.', benefits: 'One\r\nTwo',
  annualFee: 'RM 1,200', cashback: '4.35', cashbackOn: 'Petrol', travelPerks: 'no',
  minIncome: '', interest: '18%', sourceName: 'Product sheet',
  sourceUrl: 'https://example.com/a', asOf: '2026-12-25', visible: 'on',
};
const GUIDE = { title: 'T', summary: 'S', body: 'B', visible: 'on' };
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
const save = (values: Record<string, string> = CARD, slug: string | null = null) =>
  settle(saveProduct('cards', slug, NO_STATE, form(values)));
const hidden = () => {
  const values = form(CARD);
  values.delete('visible'); // browsers leave out a box that is not ticked
  return values;
};
const INPUT = {
  name: 'New card', provider: 'Demo Bank', summary: 'Short.', benefits: ['One', 'Two'],
  details: {
    annualFee: 'RM 1,200', cashback: '4.35', cashbackOn: 'Petrol', travelPerks: 'no',
    minIncome: '', interest: '18%',
  },
  sourceName: 'Product sheet', sourceUrl: 'https://example.com/a', asOf: '2026-12-25',
  visible: true,
};

test('a saved product refreshes the product pages and returns to the list', async () => {
  answer(() => result('new-card'));
  expect((await save()).error?.message).toBe('redirect:/admin?saved=new-card');
  expect(revalidateTag.mock.calls).toEqual([['products', 'max']]);
  expect(sent('mutation')[0].query).toContain('createProduct(category: $category, input: $input)');
  // Every detail is sent exactly as typed: only the API reads figures.
  expect(sent('mutation')[0].variables).toEqual({ category: 'cards', input: INPUT });
  expect(api.mock.calls[0][1]).toMatchObject({
    cache: 'no-store', headers: { authorization: 'Bearer token-1' },
  });
});

test('a changed product is saved under its own slug', async () => {
  answer(() => result('old'));
  expect((await save(CARD, 'old')).error?.message).toBe('redirect:/admin?saved=old');
  expect(sent('mutation')[0].query).toContain('updateProduct(slug: $slug, input: $input)');
  expect(sent('mutation')[0].variables).toEqual({ slug: 'old', input: INPUT });
});

test('a saved guide refreshes the guide pages', async () => {
  answer(() => result('old'));
  const { error } = await settle(saveGuide('old', NO_STATE, form(GUIDE)));
  expect(error?.message).toBe('redirect:/admin?saved=old');
  expect(revalidateTag.mock.calls).toEqual([['guides', 'max']]);
  expect(sent('mutation')[0].variables).toMatchObject({ slug: 'old' });
});

test('a hidden product or guide leaves the website at once, not after one more visitor', async () => {
  answer(() => result('old'));
  await settle(saveProduct('cards', 'old', NO_STATE, hidden()));
  const guide = form(GUIDE);
  guide.delete('visible');
  await settle(saveGuide('old', NO_STATE, guide));
  expect(revalidateTag.mock.calls).toEqual([
    ['products', 'max'], ['products:old', { expire: 0 }],
    ['guides', 'max'], ['guides:old', { expire: 0 }],
  ]);
});

test('problems come back beside the typed values, and nothing is refreshed', async () => {
  answer(() => result(null, [{ field: 'name', message: 'Taken.' }]));
  expect((await save()).value).toEqual({
    values: CARD, problems: { name: 'Taken.' },
    message: 'Nothing was saved yet. Please fix the marked fields.',
  });
  expect(revalidateTag).not.toHaveBeenCalled();
});

test('a problem with no field is shown as the message', async () => {
  answer(() => result(null, [{ field: '', message: 'This product no longer exists.' }]));
  expect((await save(CARD, 'gone')).value).toMatchObject({
    problems: {}, message: 'This product no longer exists.',
  });
});

test.each(['abc', '-5', '1e3', '1,2', '0x10', 'RM 2.50'])(
  '"%s" as a fee arrives unchanged, and the API\'s problem shows beside the field',
  async (annualFee) => {
    answer(() => result(null, [{ field: 'annualFee', message: 'Enter an amount.' }]));
    const { value } = await save({ ...CARD, annualFee });
    expect(value!.problems).toEqual({ annualFee: 'Enter an amount.' });
    expect(value!.values.annualFee).toBe(annualFee);
    expect(sent('mutation')[0].variables.input.details.annualFee).toBe(annualFee);
  });

test('an empty figure is sent empty, which means not known', async () => {
  answer(() => result('new-card'));
  await save({ ...CARD, annualFee: '' });
  expect(sent('mutation')[0].variables.input.details.annualFee).toBe('');
});

test('an ended session keeps the typed text', async () => {
  answer(() => refusal('UNAUTHENTICATED'));
  const ended = {
    values: CARD, problems: {},
    message: 'Your session has ended. Sign in again in a new tab, then press Save.',
  };
  expect((await save(CARD, 'old')).value).toEqual(ended);
  cookie.value = undefined;
  expect((await save(CARD, 'old')).value).toEqual(ended);
  expect((await save()).value!.message)
    .toBe('Your session has ended. Sign in again in a new tab, then press Add card.');
});

test('an account that may only look is told so', async () => {
  answer(() => refusal('FORBIDDEN'));
  expect((await save()).value).toMatchObject({
    values: CARD, message: 'This account may not change anything.',
  });
});

test('a sleeping API is woken first and gets the save once', async () => {
  let wakes = 0;
  answer(() => result('new-card'), () => (++wakes < 3 ? down() : viewer()));
  expect((await save()).error?.message).toBe('redirect:/admin?saved=new-card');
  expect([sent('viewer').length, sent('mutation').length]).toEqual([3, 1]);
});

test('a save that got no answer is never sent again', async () => {
  answer(down);
  expect((await save()).value).toEqual({
    values: CARD, problems: {},
    message: 'The service did not answer. Check the list before saving again.',
  });
  expect(sent('mutation')).toHaveLength(1);
});

test('when the API cannot be woken nothing is sent, and that is said', async () => {
  answer(() => result('new-card'), down);
  expect((await save()).value).toMatchObject({
    values: CARD, message: 'The service did not answer, so nothing was saved. Please try again.',
  });
  expect(sent('mutation')).toHaveLength(0);
});

test('far too much text is explained and not sent', async () => {
  const { value } = await settle(
    saveGuide(null, NO_STATE, form({ ...GUIDE, body: 'x'.repeat(50_000) })));
  expect(value!.message).toBe('This is too much text to save. Please shorten it.');
  expect(value!.values.body).toHaveLength(50_000);
  expect(api).not.toHaveBeenCalled();
});

test('reading retries while the API wakes, but not when it says no', async () => {
  api.mockImplementationOnce(async () => down());
  api.mockImplementation(async () => viewer());
  expect((await settle(adminRequest('{ viewer { role } }'))).value)
    .toEqual({ viewer: { role: 'OWNER' } });
  expect(api).toHaveBeenCalledTimes(2);

  for (const [code, kind] of [['UNAUTHENTICATED', SignedOutError], ['FORBIDDEN', NotAllowedError]] as const) {
    api.mockReset();
    api.mockImplementation(async () => refusal(code));
    expect((await settle(adminRequest('{ banks { slug } }'))).error).toBeInstanceOf(kind);
    expect(api).toHaveBeenCalledTimes(1);
  }
  api.mockImplementation(async () => down());
  expect((await settle(adminRequest('{ banks { slug } }'))).error).toBeInstanceOf(ApiError);
});

type Role = 'OWNER' | 'DEMO';
/** Answers every question of an admin page at once. */
function pageData(role: Role, data: object) {
  api.mockImplementation(async () =>
    Response.json({ data: { viewer: { role, login: 'owner' }, ...data } }));
}
const html = async (page: Promise<ReactNode>) =>
  renderToStaticMarkup(createElement('main', null, await page));
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const unescape = (text: string) => text.replaceAll('&quot;', '"').replaceAll('&#x27;', "'")
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

/** What a browser would send if Save were pressed on this page without touching anything. */
function untouched(page: string): FormData {
  const data = new FormData();
  const attribute = (tag: string, name: string) =>
    unescape(new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? '');
  for (const [tag] of page.matchAll(/<input [^>]*>/g)) {
    const box = attribute(tag, 'type') === 'checkbox';
    if (!box) data.set(attribute(tag, 'name'), attribute(tag, 'value'));
    else if (tag.includes(' checked=""')) data.set(attribute(tag, 'name'), 'on');
  }
  for (const [, tag, text] of page.matchAll(/<textarea ([^>]*)>([^<]*)<\/textarea>/g)) {
    data.set(attribute(` ${tag}`, 'name'), unescape(text));
  }
  for (const [, tag, options] of page.matchAll(/<select ([^>]*)>(.*?)<\/select>/g)) {
    const chosen = /<option [^>]*selected=""[^>]*>/.exec(options) ?? /<option [^>]*>/.exec(options);
    data.set(attribute(` ${tag}`, 'name'), attribute(chosen![0], 'value'));
  }
  return data;
}

const FIGURES: Product['details'][] = [
  { annualFee: 250, cashback: 435, cashbackOn: 'Petrol & "more"', travelPerks: true,
    minIncome: 3_600_000, interest: 1_800 },
  { annualFee: 0, cashback: 0, travelPerks: false },
  {},
];

test.each(FIGURES)('opening and saving a product without a change keeps %o', async (details) => {
  const product = madeUp('plain', details);
  pageData('OWNER', { adminProduct: { visible: true, product } });
  const page = await html(EditProductPage(params('plain')));
  answer(() => result('plain'));
  await settle(saveProduct('cards', 'plain', NO_STATE, untouched(page)));
  const { input } = sent('mutation')[0].variables;
  expect(readDetails(categoryBySlug('cards')!, input.details as Record<string, string>))
    .toEqual({ details: product.details, problems: [] });
  expect(input).toEqual({
    name: product.name, provider: product.provider, summary: product.summary,
    benefits: product.benefits, details: input.details, sourceName: product.sourceName,
    sourceUrl: product.sourceUrl, asOf: product.asOf, visible: true,
  });
});

test('the form asks for everything in order, and says that a figure may be left empty', async () => {
  pageData('OWNER', { adminProduct: { visible: false, product: madeUp('plain') } });
  const page = await html(EditProductPage(params('plain')));
  const labels = [...page.matchAll(/<label for="[^"]*">([^<]*)<\/label>/g)].map(([, text]) => text);
  expect(labels).toEqual(['Product name', 'Provider', 'Short description', 'Benefits',
    'Annual fee (RM)', 'Cashback (%)', 'What earns the highest cashback', 'Travel perks',
    'Minimum yearly income (RM)', 'Interest a year (%)', 'Source name', 'Source link',
    'Figures collected on']);
  expect(page).toContain('0 for no fee. Leave empty if not known');
  expect(page.match(/Leave empty if not known/g))
    .toHaveLength(categoryBySlug('cards')!.details.length);
  expect([...page.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]))
    .toEqual([['', 'Not known'], ['yes', 'Yes'], ['no', 'No']]);
  expect(page).toContain('type="date"');
  expect(untouched(page).has('visible')).toBe(false);
  expect(page).toContain('<h1>plain</h1>');
  expect(page).toContain('>Save</button>');
  expect(await generateMetadata(params('plain'))).toEqual({ title: 'plain' });
});

/** What one drop-down of a page offers, as values and texts. */
const offered = (page: string, name: string) => {
  const [, options = ''] = new RegExp(`<select id="${name}"[^>]*>(.*?)</select>`).exec(page) ?? [];
  return [...options.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
};

test('the form for a new provider offers only the two types, or not known', async () => {
  pageData('OWNER', {});
  const page = await html(NewProductPage({ params: Promise.resolve({ category: 'investments' }) }));
  expect(page).toContain('<h1>Add provider</h1>');
  expect(offered(page, 'type'))
    .toEqual([['', 'Not known'], ['Trading app', 'Trading app'], ['Robo-advisor', 'Robo-advisor']]);
  expect(page).not.toMatch(/<input [^>]*name="type"/);
  expect(offered(page, 'shariahManaged')).toEqual([['', 'Not known'], ['yes', 'Yes'], ['no', 'No']]);
  expect(untouched(page).get('type')).toBe('');
});

test.each([...providers, madeUpProvider('unsure')])(
  'opening and saving the provider $slug without a change keeps every figure', async (provider) => {
    pageData('OWNER', { adminProduct: { visible: true, product: provider } });
    const page = await html(EditProductPage(params(provider.slug)));
    answer(() => result(provider.slug));
    await settle(saveProduct('investments', provider.slug, NO_STATE, untouched(page)));
    const { input } = sent('mutation')[0].variables;
    expect(readDetails(categoryBySlug('investments')!, input.details as Record<string, string>))
      .toEqual({ details: provider.details, problems: [] });
  });

test('the form for a new loan says that repayment times are in months', async () => {
  pageData('OWNER', {});
  const page = await html(NewProductPage({ params: Promise.resolve({ category: 'loans' }) }));
  const labels = [...page.matchAll(/<label for="[^"]*">([^<]*)<\/label>/g)].map(([, text]) => text);
  expect(labels).toContain('Shortest repayment time (months)');
  expect(labels).toContain('Longest repayment time (months)');
});

test('the demo admin can read a product but not save it', async () => {
  pageData('DEMO', { adminProduct: { visible: true, product: madeUp('plain') } });
  const page = await html(EditProductPage(params('plain')));
  expect(page).toContain('Demo admin: you can look, but not change anything.');
  expect(page).toContain('<fieldset disabled="">');
  expect(page).not.toContain('<button');
});

test('a product or category that does not exist is not found', async () => {
  pageData('OWNER', { adminProduct: null });
  await expect(EditProductPage(params('gone'))).rejects.toThrow('not found');
  pageData('OWNER', { adminProduct: { visible: true,
    product: { ...madeUp('boat'), category: 'boats' } } });
  await expect(EditProductPage(params('boat'))).rejects.toThrow('not found');
  await expect(NewProductPage({ params: Promise.resolve({ category: 'boats' }) }))
    .rejects.toThrow('not found');
});

const newCard = () => NewProductPage({ params: Promise.resolve({ category: 'cards' }) });

test('only the owner gets the page for a new product', async () => {
  pageData('DEMO', {});
  await expect(newCard()).rejects.toThrow('redirect:/admin');
  pageData('OWNER', {});
  const page = await html(newCard());
  expect(page).toContain('<h1>Add card</h1>');
  expect(page).toContain('>Add card</button>');
  expect(untouched(page).get('visible')).toBe('on');
});

test.each([
  ['2026-12-25T15:59:00Z', '2026-12-25'],
  ['2026-12-25T16:01:00Z', '2026-12-26'],
])('at %s a new product is dated %s, as in Malaysia', async (now, day) => {
  vi.stubEnv('TZ', 'America/Los_Angeles');
  vi.setSystemTime(new Date(now));
  pageData('OWNER', {});
  expect(untouched(await html(newCard())).get('asOf')).toBe(day);
});

const LIST = {
  adminProducts: [
    { visible: true, product: { category: 'cards', slug: 'real', name: 'Real card' } },
    { visible: false, product: { category: 'cards', slug: 'old', name: 'Old card' } },
  ],
  adminGuides: [{ visible: true, guide: { slug: 'tips', title: 'Tips' } }],
};
const front = (saved?: string) => AdminPage({ searchParams: Promise.resolve({ saved }) });

test('the list has each category with its Add button, then the guides', async () => {
  pageData('OWNER', LIST);
  const page = await html(front('real'));
  expect([...page.matchAll(/<h2>([^<]*)<\/h2>/g)].map(([, text]) => text))
    .toEqual([...CATEGORIES.map(({ name }) => name), 'Guides']);
  expect(page).toContain('href="/admin/new-product/cards">Add card</a>');
  expect(page).toContain('href="/admin/new-product/investments">Add provider</a>');
  expect(page).toContain('href="/admin/products/real">Real card</a></li>');
  expect(page).toContain('href="/admin/products/old">Old card</a><span class="tag">Hidden</span>');
  expect(page).toContain('href="/admin/guides/tips">Tips</a>');
  expect(page).toContain('Saved: Real card.');
  expect(sent('viewer')[0].query).toContain('adminProducts');
});

test('the demo admin gets no Add button', async () => {
  pageData('DEMO', LIST);
  const page = await html(front());
  expect(page).toContain('Old card');
  expect(page).not.toContain('Add card');
  expect(page).not.toContain('Add guide');
});

test('a callback request names the product', async () => {
  pageData('DEMO', { callbackRequests: [{
    id: '1', name: 'Aisyah Demo', maskedPhone: '01X', maskedEmail: 'a***', productName: 'Real card',
    createdAt: '2026-12-25T00:00:00Z', announced: true, reveals: [],
  }] });
  expect(await html(RequestsPage())).toContain('<p>Real card<br/>');
  expect(sent('viewer')[0].query).toContain('productName');
  expect(sent('viewer')[0].query).not.toContain('cardName');
});
