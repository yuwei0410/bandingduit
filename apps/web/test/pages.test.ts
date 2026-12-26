import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ProductPage, { generateMetadata } from '../src/app/[category]/[slug]/page';
import { madeUpAccount, madeUpProvider } from './fixtures';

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

// The API knows loans before the website lists them: their pages must not open yet.
test('a loan has no page yet, even though its category is described', async () => {
  const params = Promise.resolve({ category: 'loans', slug: 'made-up-loan' });
  expect(await generateMetadata({ params })).toEqual({});
  await expect(ProductPage({ params })).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('a product that the API does not have is not found', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { product: null } }));
  const params = Promise.resolve({ category: 'cards', slug: 'awan-lite' });
  await expect(ProductPage({ params })).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
});

test('a savings account has its page, with its conditions and a way back to the list', async () => {
  const account = madeUpAccount('made-up-saver', {
    basicRate: 25, highestRate: 300, highestRateOn: 'Money in a made-up pot',
  });
  fetchMock.mockImplementation(async () => Response.json({ data: { product: account } }));
  const params = Promise.resolve({ category: 'savings', slug: account.slug });
  expect(await generateMetadata({ params }))
    .toEqual({ title: account.name, description: account.summary });
  const html = renderToStaticMarkup(await ProductPage({ params }));
  expect(html).toContain('<dt>Conditions for the highest rate</dt><dd>Money in a made-up pot</dd>');
  expect(html).toContain('<a href="/savings">Back to all accounts</a>');
  expect(html).toContain('Request a callback about this account (demo)');
});

test('an investment provider has its page, with its type and a way back to the list', async () => {
  const provider = madeUpProvider('made-up-broker', { type: 'Robo-advisor' });
  fetchMock.mockImplementation(async () => Response.json({ data: { product: provider } }));
  const params = Promise.resolve({ category: 'investments', slug: provider.slug });
  expect(await generateMetadata({ params }))
    .toEqual({ title: provider.name, description: provider.summary });
  const html = renderToStaticMarkup(await ProductPage({ params }));
  expect(html).toContain('<dt>Type</dt><dd>Robo-advisor</dd>');
  expect(html).toContain('<a href="/investments">Back to all providers</a>');
  expect(html).toContain('Request a callback about this provider (demo)');
});
