import { jwtVerify } from 'jose';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { reveal } from '../src/app/admin/requests/actions';
import { POST as upkeep } from '../src/app/api/upkeep/route';

const cookie = vi.hoisted((): { value?: string } => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined) }),
}));

const SECRET = 'web-test-secret-that-is-long-enough';
const CONTACT = { phone: '012-345 6789', email: 'aisyah@example.com' };
const ID = '7b0f3c1e-52a4-4c55-9d51-0d7f3f2f1a11';
const api = vi.fn<typeof fetch>();
const logged: unknown[][] = [];
const down = () => new Response('', { status: 502 });
const data = (value: object) => Response.json({ data: value });
const refusal = (code: string) =>
  Response.json({ data: null, errors: [{ message: 'no', extensions: { code } }] });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('fetch', api);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
  vi.stubEnv('SESSION_SECRET', SECRET);
  cookie.value = 'token-1';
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

function answer(change: () => Response, wake = () => data({ viewer: { role: 'OWNER' } })) {
  api.mockImplementation(async (_url, init) =>
    (init!.body as string).includes('mutation') ? change() : wake());
}
const changes = () => api.mock.calls.map(([, init]) => ({
  ...(JSON.parse(init!.body as string) as { query: string; variables: object }),
  authorization: new Headers(init!.headers).get('authorization')!,
})).filter(({ query }) => query.includes('mutation'));

async function settle<T>(work: Promise<T>): Promise<T> {
  let done = false;
  const settled = work.finally(() => (done = true));
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    await vi.runAllTimersAsync();
  }
  return settled;
}

test('a reveal is asked for once, as the person signed in', async () => {
  answer(() => data({ contact: CONTACT }));
  expect(await settle(reveal(ID))).toEqual({ contact: CONTACT });
  expect(changes()).toHaveLength(1);
  expect(changes()[0]).toMatchObject({ variables: { id: ID }, authorization: 'Bearer token-1' });
  expect(changes()[0].query).toContain('revealContact');
});

test.each<[string, () => Response, string]>([
  ['the request was deleted', () => data({ contact: null }), 'This request no longer exists.'],
  ['the session ended', () => refusal('UNAUTHENTICATED'),
    'Your session has ended. Please sign in again.'],
  ['the account may not', () => refusal('FORBIDDEN'), 'This account may not see the details.'],
  ['there is no answer', down,
    'The service did not answer. The reveal may have been recorded. Please try again.'],
])('it is explained when %s', async (_name, change, message) => {
  answer(change);
  expect(await settle(reveal(ID))).toEqual({ message });
  expect(changes()).toHaveLength(1);
});

test('when the API cannot be woken nothing is asked for or recorded', async () => {
  answer(() => data({ contact: CONTACT }), down);
  expect(await settle(reveal(ID)))
    .toEqual({ message: 'The service did not answer. Please try again.' });
  expect(changes()).toHaveLength(0);
});

test('revealed details are never logged', async () => {
  answer(() => Response.json({ data: { contact: CONTACT }, errors: [{ message: 'odd' }] }));
  await settle(reveal(ID));
  expect(logged.length).toBeGreaterThan(0);
  expect(JSON.stringify(logged)).not.toMatch(/345|aisyah/);
});

test('upkeep reaches the API with a pass, without anybody signed in', async () => {
  cookie.value = undefined;
  answer(() => data({ upkeep: true }));
  expect((await settle(upkeep())).status).toBe(204);
  expect(changes()).toHaveLength(1);
  expect(changes()[0].query).toContain('upkeep');
  await jwtVerify(changes()[0].authorization.slice(7), new TextEncoder().encode(SECRET), {
    audience: 'bandingduit-visitor',
  });
});

test('failed upkeep is reported, so that Vercel shows it as failed', async () => {
  answer(down);
  expect((await settle(upkeep())).status).toBe(503);
  vi.stubEnv('SESSION_SECRET', '');
  expect((await settle(upkeep())).status).toBe(503);
  expect(logged.length).toBe(2);
});
