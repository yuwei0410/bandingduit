import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { saveCard, saveGuide } from '../src/app/admin/actions';
import { adminRequest, NotAllowedError, SignedOutError } from '../src/lib/admin-api';
import { ApiError } from '../src/lib/ask-api';
import { NO_STATE } from '../src/lib/form-state';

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
  name: 'New card', bankSlug: 'awan', annualFeeRm: '1,200', cashbackPercent: '4.35',
  minAnnualIncomeRm: '24000', interestRatePercent: '18', summary: 'Short.',
  perks: 'One\r\nTwo', visible: 'on',
};
const GUIDE = { title: 'T', summary: 'S', body: 'B', visible: 'on' };
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
const save = (values: Record<string, string> = CARD, slug: string | null = null) =>
  settle(saveCard(slug, NO_STATE, form(values)));

test('a saved card refreshes the card pages and returns to the list', async () => {
  answer(() => result('new-card'));
  expect((await save()).error?.message).toBe('redirect:/admin?saved=new-card');
  expect(revalidateTag.mock.calls).toEqual([['cards', 'max']]);
  expect(sent('mutation')[0].variables).toEqual({
    slug: null,
    input: {
      name: 'New card', bankSlug: 'awan', annualFeeRm: 1200, cashbackPercent: 4.35,
      hasTravelPerks: false, minAnnualIncomeRm: 24000, interestRatePercent: 18,
      summary: 'Short.', perks: ['One', 'Two'], visible: true,
    },
  });
  expect(api.mock.calls[0][1]).toMatchObject({
    cache: 'no-store', headers: { authorization: 'Bearer token-1' },
  });
});

test('a saved guide refreshes the guide pages', async () => {
  answer(() => result('old'));
  const { error } = await settle(saveGuide('old', NO_STATE, form(GUIDE)));
  expect(error?.message).toBe('redirect:/admin?saved=old');
  expect(revalidateTag.mock.calls).toEqual([['guides', 'max']]);
  expect(sent('mutation')[0].variables).toMatchObject({ slug: 'old' });
});

test('a hidden card or guide leaves the website at once, not after one more visitor', async () => {
  answer(() => result('old'));
  const card = form(CARD);
  card.delete('visible'); // browsers leave out a box that is not ticked
  await settle(saveCard('old', NO_STATE, card));
  const guide = form(GUIDE);
  guide.delete('visible');
  await settle(saveGuide('old', NO_STATE, guide));
  expect(revalidateTag.mock.calls).toEqual([
    ['cards', 'max'], ['cards:old', { expire: 0 }],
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
  answer(() => result(null, [{ field: '', message: 'This card no longer exists.' }]));
  expect((await save(CARD, 'gone')).value).toMatchObject({
    problems: {}, message: 'This card no longer exists.',
  });
});

test.each(['abc', '', '-5', '1e3', '1,2', '0x10'])(
  '"%s" as a fee reaches the API as a value it always refuses', async (annualFeeRm) => {
    answer(() => result(null, [{ field: 'annualFeeRm', message: 'Enter a whole number.' }]));
    const { value } = await save({ ...CARD, annualFeeRm });
    expect(value!.problems.annualFeeRm).toBe('Enter a whole number.');
    expect(sent('mutation')[0].variables.input.annualFeeRm).toBe(-1);
  });

test('an ended session keeps the typed text', async () => {
  answer(() => refusal('UNAUTHENTICATED'));
  const ended = {
    values: CARD, problems: {},
    message: 'Your session has ended. Sign in again in a new tab, then press Save.',
  };
  expect((await save()).value).toEqual(ended);
  cookie.value = undefined;
  expect((await save()).value).toEqual(ended);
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
