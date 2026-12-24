import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fetchCard, fetchCards } from '../src/lib/api';
import { ApiError } from '../src/lib/ask-api';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

/** Runs a request to completion, skipping the pauses between retries. */
async function settle<T>(promise: Promise<T>) {
  const result = promise.then(
    (value) => ({ value, error: undefined }),
    (error: unknown) => ({ value: undefined, error }),
  );
  await vi.runAllTimersAsync();
  return result;
}

test('a failing API throws and never returns an empty list', async () => {
  fetchMock.mockImplementation(async () => new Response('', { status: 503 }));
  const { value, error } = await settle(fetchCards());
  expect(value).toBeUndefined();
  expect(error).toBeInstanceOf(ApiError);
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

test('GraphQL errors throw', async () => {
  fetchMock.mockImplementation(async () => Response.json({ errors: [{ message: 'x' }] }));
  expect((await settle(fetchCards())).error).toBeInstanceOf(ApiError);
});

test('an API that wakes up on the second try succeeds', async () => {
  fetchMock
    .mockRejectedValueOnce(new Error('connection refused'))
    .mockImplementation(async () => Response.json({ data: { cards: [] } }));
  expect((await settle(fetchCards())).value).toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('an unknown card is null and its slug is sent as a variable', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { card: null } }));
  expect((await settle(fetchCard('nope'))).value).toBeNull();
  const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
  expect(body.variables).toEqual({ slug: 'nope' });
});

test('a missing API_URL is reported', async () => {
  vi.stubEnv('API_URL', '');
  const { error } = await settle(fetchCards());
  expect((error as Error).message).toContain('API_URL');
});

test('keeps trying for 42 seconds while the API wakes', async () => {
  const start = Date.now();
  fetchMock.mockImplementation(async () =>
    Date.now() - start < 40_000
      ? new Response('', { status: 502 })
      : Response.json({ data: { cards: [] } }));
  expect((await settle(fetchCards())).value).toEqual([]);
});

test('pages are tagged so an edit can refresh them', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { cards: [] } }));
  await settle(fetchCards());
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { revalidate: 300, tags: ['cards'] } });
});

test('a card page has a tag of its own, so that hiding it can remove it at once', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { card: null } }));
  await settle(fetchCard('awan-lite'));
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { tags: ['cards', 'cards:awan-lite'] } });
});
