import { jwtVerify } from 'jose';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { askQuestion } from '../src/app/ask/actions';
import AskPage from '../src/app/ask/page';
import { AskForm, Reply } from '../src/components/AskForm';
import { NO_STATE } from '../src/lib/form-state';
import { freeAiAllowed } from '../src/lib/region';

const request = vi.hoisted((): { headers: Headers } => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({
  headers: async () => request.headers,
  cookies: async () => { throw new Error('The public form must not read cookies'); },
}));

const SECRET = 'web-test-secret-that-is-long-enough';
const QUESTION = 'Which card has my private words?';
const api = vi.fn<typeof fetch>();
const logged: unknown[][] = [];
const down = () => new Response('', { status: 502 });
const viewer = () => Response.json({ data: { viewer: { role: 'NONE' } } });
const result = (status: string, more: object = {}) => () =>
  Response.json({ data: { result: { status, answer: null, sources: [], problems: [], ...more } } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('fetch', api);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
  vi.stubEnv('SESSION_SECRET', SECRET);
  request.headers = new Headers({ 'x-forwarded-for': '203.0.113.7', 'x-vercel-ip-country': 'MY' });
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
});

function answer(change: () => Response, wake: () => Response = viewer) {
  api.mockImplementation(async (_url, init) =>
    (init!.body as string).includes('mutation') ? change() : wake());
}
const sent = () => api.mock.calls
  .map(([, init]) => ({
    ...(JSON.parse(init!.body as string) as { query: string; variables: { question: string } }),
    pass: new Headers(init!.headers).get('authorization')!.replace('Bearer ', ''),
  })).filter(({ query }) => query.includes('mutation'));

async function ask(question = QUESTION) {
  const form = new FormData();
  form.set('question', question);
  let done = false;
  const settled = askQuestion(NO_STATE, form).finally(() => (done = true));
  // Signing takes real time and waiting for the API takes pretended time, so let both pass.
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    await vi.runAllTimersAsync();
  }
  return settled;
}
const says = (message: string, problems: Record<string, string> = {}) =>
  ({ values: { question: QUESTION }, problems, message });

test('an answer links to its sources', async () => {
  answer(result('ANSWERED', {
    answer: 'Rimba Fuel pays 8%.',
    sources: [
      { kind: 'PRODUCT_LIST', category: 'cards', slug: null, title: 'All credit cards' },
      { kind: 'PRODUCT', category: 'cards', slug: 'rimba-fuel', title: 'Rimba Fuel' },
      { kind: 'PRODUCT_LIST', category: 'savings', slug: null, title: 'All savings accounts' },
      { kind: 'PRODUCT', category: 'savings', slug: 'made-up-saver', title: 'Made-up Saver' },
      { kind: 'PRODUCT_LIST', category: 'investments', slug: null, title: 'All investments' },
      { kind: 'GUIDE', category: null, slug: 'cashback-vs-points', title: 'Cashback or points' },
    ],
  }));
  expect(await ask()).toEqual({
    ...says(''),
    reply: {
      question: QUESTION,
      answer: 'Rimba Fuel pays 8%.',
      sources: [
        { href: '/cards', title: 'All credit cards' },
        { href: '/cards/rimba-fuel', title: 'Rimba Fuel' },
        { href: '/savings', title: 'All savings accounts' },
        { href: '/savings/made-up-saver', title: 'Made-up Saver' },
        { href: '/investments', title: 'All investments' },
        { href: '/guides/cashback-vs-points', title: 'Cashback or points' },
      ],
    },
  });
  expect(sent()).toHaveLength(1);
  expect(sent()[0].variables).toEqual({ question: QUESTION });
  expect(sent()[0].query).toContain('ask(question: $question, products: true)');
  expect(sent()[0].query).toContain('sources { kind category slug title }');
  expect(api.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
});

// Sources that this website has no page for: from a newer API, or an older one.
const NOWHERE = [
  { kind: 'SOMETHING_NEW', category: 'cards', slug: 'x', title: 'Unknown kind' },
  { kind: 'CARD', category: null, slug: 'rimba-fuel', title: 'Old card' },
  { kind: 'CARD_LIST', category: null, slug: null, title: 'Old cards' },
  { kind: 'PRODUCT', category: 'boats', slug: 'x', title: 'Unknown category' },
  { kind: 'PRODUCT_LIST', category: 'boats', slug: null, title: 'Unknown list' },
  { kind: 'PRODUCT_LIST', category: null, slug: null, title: 'List of nothing' },
  { kind: 'PRODUCT', category: 'cards', slug: null, title: 'Product without a slug' },
];

test('a source without a page here is left out, and alone it cannot back an answer', async () => {
  answer(result('ANSWERED', {
    answer: 'Yes.',
    sources: [...NOWHERE, { kind: 'PRODUCT_LIST', category: 'cards', slug: null, title: 'All' }],
  }));
  expect((await ask()).reply!.sources).toEqual([{ href: '/cards', title: 'All' }]);
  answer(result('ANSWERED', { answer: 'Yes.', sources: NOWHERE }));
  expect((await ask()).reply).toEqual({ question: QUESTION, answer: null, sources: [] });
});

// The API knows loans before the website lists them: a link to them would end at "not found".
test('a loan source gets no link while loans are not listed here', async () => {
  answer(result('ANSWERED', {
    answer: 'Yes.',
    sources: [
      { kind: 'PRODUCT_LIST', category: 'loans', slug: null, title: 'All personal loans' },
      { kind: 'PRODUCT', category: 'loans', slug: 'made-up-loan', title: 'Made-up Loan' },
    ],
  }));
  expect((await ask()).reply).toEqual({ question: QUESTION, answer: null, sources: [] });
});

test('the form sends nothing but the question', () => {
  const page = renderToStaticMarkup(createElement(AskForm));
  expect(page).toContain('name="question"');
  expect(page).not.toContain('type="hidden"');
});

test('the reply names what was searched when nothing was found', () => {
  const Form = createElement(Reply, { question: 'Why?', answer: null, sources: [] });
  expect(renderToStaticMarkup(Form)).toContain(
    'I could not find that in this site&#x27;s products and guides. Try asking in another way.');
});

test('the page says what answers are made from', () => {
  const page = renderToStaticMarkup(createElement(AskPage));
  expect(page).toContain('<h1>Ask about products and guides</h1>');
  expect(page).toContain(
    'Answers are written by AI from this site&#x27;s products and guides, and can be wrong. For adults '
    + 'only. Please do not type personal details: questions go to Google, which may use them to improve '
    + 'its products.');
});

test('an unknown answer, or one without a source, is said to be unknown', async () => {
  const unknown = { ...says(''), reply: { question: QUESTION, answer: null, sources: [] } };
  answer(result('UNKNOWN'));
  expect(await ask()).toEqual(unknown);
  answer(result('ANSWERED', { answer: 'Trust me.' }));
  expect(await ask()).toEqual(unknown);
});

test('a refused question keeps its text and shows why', async () => {
  answer(result('REFUSED', { problems: [{ field: 'question', message: 'Too long.' }] }));
  expect(await ask())
    .toEqual(says('Please change the question and press Ask again.', { question: 'Too long.' }));
  answer(result('REFUSED', { problems: [{ field: '', message: 'Try again in an hour.' }] }));
  expect(await ask()).toEqual(says('Try again in an hour.'));
});

const WAKING = 'The Ask box is still waking up. Please press Ask again in a minute.';
const UNAVAILABLE = 'The Ask box is not available right now. The rest of the website works.';

test('a service that is still asleep is explained', async () => {
  answer(result('WAKING'));
  expect(await ask()).toEqual(says(WAKING));
  api.mockClear();
  answer(result('ANSWERED'), down);
  expect(await ask()).toEqual(says(WAKING));
  expect(sent()).toHaveLength(0);
});

test('an API that wakes up gets the question once', async () => {
  let wakes = 0;
  answer(result('UNKNOWN'), () => (++wakes < 3 ? down() : viewer()));
  expect((await ask()).reply).toBeDefined();
  expect(sent()).toHaveLength(1);
});

test('an API that refuses for more than a minute still gets the question', async () => {
  let waited = 0;
  const pause = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((work: () => void, ms = 0) => {
    waited += ms;
    return pause(work, ms);
  }));
  answer(result('UNKNOWN'), () => (waited < 70_000 ? down() : viewer()));
  expect((await ask()).reply).toBeDefined();
  expect(sent()).toHaveLength(1);
});

test('no answer is not repeated by itself', async () => {
  answer(down);
  expect(await ask()).toEqual(says('The service did not answer. Please try again.'));
  expect(sent()).toHaveLength(1);
});

test('an Ask box that is off is explained', async () => {
  answer(result('UNAVAILABLE'));
  expect(await ask()).toEqual(says(UNAVAILABLE));
  answer(() => Response.json({
    data: null, errors: [{ message: 'no', extensions: { code: 'UNAUTHENTICATED' } }],
  }));
  expect(await ask()).toEqual(says(UNAVAILABLE));
  api.mockClear();
  vi.stubEnv('SESSION_SECRET', 'too-short');
  expect(await ask()).toEqual(says(UNAVAILABLE));
  expect(api).not.toHaveBeenCalled();
});

test('nothing is sent from countries where Google does not allow its free service', async () => {
  answer(result('UNKNOWN'));
  for (const country of ['DE', 'GB', 'CH']) {
    request.headers.set('x-vercel-ip-country', country);
    expect(await ask()).toEqual(says(
      'The Ask box is not available in your country, because of the AI provider\'s rules. '
      + 'The rest of the website works.'));
  }
  expect(api).not.toHaveBeenCalled();
  request.headers.delete('x-vercel-ip-country');
  expect((await ask()).reply).toBeDefined();
});

test('countries are told apart', () => {
  for (const country of ['FR', 'IS', 'LI', 'NO', 'GB', 'CH', 'RE']) {
    expect(freeAiAllowed(country)).toBe(false);
  }
  for (const country of ['MY', 'SG', 'US', null, '']) expect(freeAiAllowed(country)).toBe(true);
});

test('the pass vouches for the visitor without the address, and nothing typed is logged', async () => {
  answer(down);
  await ask();
  const { payload } = await jwtVerify(sent()[0].pass, new TextEncoder().encode(SECRET), {
    issuer: 'bandingduit-web', audience: 'bandingduit-visitor',
  });
  expect(payload.sub).toMatch(/^[\w-]{22}$/);
  answer(result('UNKNOWN'), down);
  await ask();
  expect(logged.length).toBeGreaterThan(0);
  expect(JSON.stringify([payload, logged])).not.toMatch(/203\.0|private words/);
});

test('endless text is cut before it is sent', async () => {
  answer(result('REFUSED'));
  await ask('x'.repeat(50_000));
  expect(sent()[0].variables.question.length).toBe(1_000);
});
