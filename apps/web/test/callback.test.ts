import { jwtVerify } from 'jose';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { requestCallback } from '../src/app/request-callback/actions';
import RequestCallbackPage from '../src/app/request-callback/page';
import ThanksPage from '../src/app/request-callback/thanks/page';
import { NO_STATE } from '../src/lib/form-state';
import { accounts, products, providers } from './fixtures';

const request = vi.hoisted((): { headers: Headers } => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({
  headers: async () => request.headers,
  cookies: async () => { throw new Error('The public form must not read cookies'); },
}));
const link = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(link.query),
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

const SECRET = 'web-test-secret-that-is-long-enough';
const api = vi.fn<typeof fetch>();
const logged: unknown[][] = [];
const down = () => new Response('', { status: 502 });
const viewer = () => Response.json({ data: { viewer: { role: 'NONE' } } });
const result = (saved: boolean, problems: object[] = []) =>
  Response.json({ data: { result: { saved, problems } } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('fetch', api);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
  vi.stubEnv('SESSION_SECRET', SECRET);
  request.headers = new Headers({ 'x-forwarded-for': '203.0.113.7' });
  for (const method of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  api.mockReset();
  logged.length = 0;
  link.query = '';
});

function answer(change: () => Response, wake: () => Response = viewer) {
  api.mockImplementation(async (_url, init) =>
    (init!.body as string).includes('mutation') ? change() : wake());
}
interface Sent { query: string; variables: { input: Record<string, string> }; pass: string }
const sent = (kind: 'mutation' | 'viewer'): Sent[] =>
  api.mock.calls.map(([, init]) => ({
    ...(JSON.parse(init!.body as string) as Omit<Sent, 'pass'>),
    pass: new Headers(init!.headers).get('authorization')!.replace('Bearer ', ''),
  })).filter(({ query }) => query.includes('mutation') === (kind === 'mutation'));

const TYPED = {
  id: '7b0f3c1e-52a4-4c55-9d51-0d7f3f2f1a11', name: 'Aisyah Test', phone: '012-345 6789',
  email: 'aisyah@example.com', productSlug: 'pb-quantum-visa', attempt: '2',
};
async function send(values: Record<string, string> = TYPED) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  let done = false;
  const settled = requestCallback(NO_STATE, form).then(
    (value) => ({ value, error: undefined }), (error: Error) => ({ value: undefined, error }))
    .finally(() => (done = true));
  // Signing takes real time and waiting for the API takes pretended time, so let both pass.
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    await vi.runAllTimersAsync();
  }
  return settled;
}
const says = (message: string, problems = {}) => ({ values: TYPED, problems, message });
const open = async (pass: string) =>
  (await jwtVerify(pass, new TextEncoder().encode(SECRET), {
    issuer: 'bandingduit-web', audience: 'bandingduit-visitor', requiredClaims: ['exp'],
  })).payload;

test('a request is sent as typed and leads to the thanks page', async () => {
  answer(() => result(true));
  expect((await send()).error?.message).toBe('redirect:/request-callback/thanks');
  expect(sent('mutation')).toHaveLength(1);
  expect(sent('mutation')[0].variables).toEqual({ input: { ...TYPED, attempt: 2 } });
  expect(api.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
});

const { productSlug, ...WITHOUT_PRODUCT } = TYPED;

test('the form sends a product, whatever else it holds', async () => {
  answer(() => result(true));
  for (const values of [TYPED, { ...TYPED, productSlug: '' }, { ...TYPED, cardSlug: 'awan-lite' }]) {
    await send(values);
  }
  await send(WITHOUT_PRODUCT); // no product field
  await send({ ...WITHOUT_PRODUCT, cardSlug: 'awan-lite' }); // as the first version of this website did
  expect(sent('mutation')).toHaveLength(5);
  for (const { variables } of sent('mutation')) expect(variables.input).not.toHaveProperty('cardSlug');
  expect(sent('mutation').map(({ variables }) => variables.input.productSlug))
    .toEqual([productSlug, '', productSlug, '', '']);
});

test('problems come back beside the typed values', async () => {
  answer(() => result(false, [{ field: 'phone', message: 'Enter a number.' }]));
  expect((await send()).value)
    .toEqual(says('Please fix the marked fields and press Send again.', { phone: 'Enter a number.' }));
  answer(() => result(false, [{ field: '', message: 'Please try again in an hour.' }]));
  expect((await send()).value).toEqual(says('Please try again in an hour.'));
});

test('a sleeping API is woken first and gets the request once', async () => {
  let wakes = 0;
  answer(() => result(true), () => (++wakes < 3 ? down() : viewer()));
  expect((await send()).error?.message).toBe('redirect:/request-callback/thanks');
  expect([sent('viewer').length, sent('mutation').length]).toEqual([3, 1]);
});

test('when the API cannot be woken nothing is sent, and that is said', async () => {
  answer(() => result(true), down);
  expect((await send()).value)
    .toEqual(says('The service did not answer, so nothing was sent. Please try again.'));
  expect(sent('mutation')).toHaveLength(0);
});

test('a request that got no answer is not repeated by itself, and is safe to send again', async () => {
  answer(down);
  expect((await send()).value).toEqual(
    says('The service did not answer. Press Send again: your request is only saved once.'));
  expect(sent('mutation')).toHaveLength(1);
});

const UNAVAILABLE = 'The form is not available right now. The rest of the website works.';

test('a missing or different secret is explained', async () => {
  answer(() => Response.json({
    data: null, errors: [{ message: 'no', extensions: { code: 'UNAUTHENTICATED' } }],
  }));
  expect((await send()).value).toEqual(says(UNAVAILABLE));
  for (const secret of ['', 'too-short']) {
    api.mockClear();
    vi.stubEnv('SESSION_SECRET', secret);
    expect((await send()).value).toEqual(says(UNAVAILABLE));
    expect(api).not.toHaveBeenCalled();
  }
});

test('visitors are told apart without passing on their address', async () => {
  answer(() => result(true));
  await send();
  await send();
  request.headers = new Headers({ 'x-forwarded-for': '203.0.113.8, 10.0.0.1' });
  await send();
  request.headers = new Headers({ 'x-forwarded-for': '203.0.113.8' });
  await send();
  request.headers = new Headers();
  await send();
  const passes = await Promise.all(sent('mutation').map(({ pass }) => open(pass)));
  const [first, again, other, sameOther, unknown] = passes.map(({ sub }) => sub!);
  expect(first).toMatch(/^[\w-]{22}$/);
  expect(again).toBe(first);
  expect(sameOther).toBe(other);
  expect(new Set([first, other, unknown]).size).toBe(3);
  expect(passes[0].exp! - passes[0].iat!).toBe(300);
  expect(JSON.stringify(passes)).not.toContain('203.0.113');
});

test('nothing a visitor typed is logged', async () => {
  answer(down);
  await send();
  answer(() => result(true), down);
  await send();
  expect(logged.length).toBeGreaterThan(0);
  expect(JSON.stringify(logged)).not.toMatch(/345|aisyah|203\.0/i);
});

test('a form without an ID or attempt gets them, and endless text is cut before it is sent', async () => {
  answer(() => result(false));
  await send({ ...TYPED, id: '', attempt: '', name: 'x'.repeat(50_000) });
  const { id, name, attempt } = sent('mutation')[0].variables.input;
  expect(attempt).toBe(1);
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(name.length).toBeLessThanOrEqual(1_000);
  expect(name.length).toBeGreaterThan(80); // so the API still says that it is too long
});

const listed = (cards: object[], savings: object[] = [], investments: object[] = []) =>
  api.mockImplementation(async (_url, init) => {
    const { category } = JSON.parse(init!.body as string).variables as { category: string };
    const found = ({ cards, savings, investments } as Record<string, object[]>)[category];
    return Response.json({ data: { products: found } });
  });
const page = async (query = '') => {
  link.query = query;
  return renderToStaticMarkup(await RequestCallbackPage());
};

test('the form offers the products of every category, in named groups', async () => {
  listed(products, accounts, providers);
  const html = await page();
  const group = (label: string, found: typeof products) => `<optgroup label="${label}">`
    + `${found.map(({ slug, name }) => `<option value="${slug}">${name}</option>`).join('')}</optgroup>`;
  expect(html).toContain('<label for="productSlug">Product of interest</label>');
  expect(html).toContain('<option value="" selected="">Choose a product</option>'
    + `${group('Credit cards', products)}${group('Savings accounts', accounts)}`
    + `${group('Investments', providers)}</select>`);
  expect(api.mock.calls.map(([, init]) => JSON.parse(init!.body as string).variables))
    .toEqual([{ category: 'cards' }, { category: 'savings' }, { category: 'investments' }]);
});

test('a link from a product page chooses that product, and an unknown one chooses nothing', async () => {
  listed(products, accounts, providers);
  expect(await page('product=moomoo')).toContain('<option value="moomoo" selected="">');
  expect(await page('product=pb-quantum-visa')).toContain('<option value="pb-quantum-visa" selected="">');
  expect(await page('product=gxbank-gx-account')).toContain('<option value="gxbank-gx-account" selected="">');
  const unknown = await page('product=awan-lite');
  expect(unknown).toContain('<option value="" selected="">Choose a product</option>');
  expect(unknown.match(/selected/g)).toHaveLength(1);
});

test('a category without products gets no empty group', async () => {
  listed([]);
  const html = await page();
  expect(html).toContain('Choose a product');
  expect(html).not.toContain('<optgroup');
  listed(products, []);
  const cardsOnly = await page();
  expect(cardsOnly).not.toContain('Savings accounts');
  expect(cardsOnly).not.toContain('Investments');
});

test('the page says that this is a demo and that nothing reaches a company', async () => {
  listed(products, accounts);
  expect(await page()).toContain('This is a demo. Please enter made-up details, not your real ones. '
    + 'Nobody will call you. We are not connected to any company listed here, and nothing is sent to '
    + 'them. Requests are deleted after 30 days.');
});

test('the thank-you page leads to the home page', () => {
  expect(renderToStaticMarkup(createElement(ThanksPage))).toContain('<a href="/">');
});
