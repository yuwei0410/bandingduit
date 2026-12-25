import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ProductPage, { generateMetadata } from '../src/app/[category]/[slug]/page';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test/graphql');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

// Any address of two parts that no other page claims lands here, such as /wp-admin/setup.
test('an address of no known category is not found, without asking the API', async () => {
  const params = Promise.resolve({ category: 'nope', slug: 'hlb-wise' });
  expect(await generateMetadata({ params })).toEqual({});
  await expect(ProductPage({ params })).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('a product that the API does not have is not found', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { product: null } }));
  const params = Promise.resolve({ category: 'cards', slug: 'awan-lite' });
  await expect(ProductPage({ params })).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
});
