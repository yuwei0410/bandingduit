import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { wakeAddress, wakeUp } from '../src/lib/wake';

const URL_ = 'https://api.test/wake';
const api = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', api);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  api.mockReset();
});

async function wake() {
  const done = wakeUp(URL_);
  await vi.runAllTimersAsync();
  await done;
}

test('calls again until the services are awake, and then stops', async () => {
  api.mockRejectedValueOnce(new TypeError('Failed to fetch')) // a refusal without our header
    .mockResolvedValueOnce(new Response('', { status: 502 }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  await wake();
  expect(api).toHaveBeenCalledTimes(3);
});

test('gives up quietly', async () => {
  api.mockRejectedValue(new TypeError('Failed to fetch'));
  await wake();
  expect(api.mock.calls.length).toBeLessThanOrEqual(12);
});

test('sends nothing about the visitor', async () => {
  api.mockResolvedValue(Response.json({ ok: true }));
  await wake();
  expect(api.mock.calls).toEqual([[URL_, {
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  }]]);
});

test.each([
  ['https://api.test/graphql', 'https://api.test/wake'],
  ['http://localhost:4000/graphql', 'http://localhost:4000/wake'],
  ['http://api:4000/graphql', undefined], // inside Docker, out of reach for browsers
  ['', undefined],
])('the address for %s', (apiUrl, address) => {
  vi.stubEnv('API_URL', apiUrl);
  expect(wakeAddress('/wake')).toBe(address);
});
