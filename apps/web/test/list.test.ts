import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { ProductList } from '../src/components/ProductList';
import { NO_CHOICES, saveChoices } from '../src/lib/choices';
import { madeUpAccount } from './fixtures';

// A page built on the server has no choices. Reading them as the browser does shows what a tick does.
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useSyncExternalStore: (_subscribe: unknown, inTheBrowser: () => string) => inTheBrowser(),
}));

const account = (slug: string, shariah: boolean) => madeUpAccount(slug, {
  basicRate: 25, highestRate: 300, highestRateOn: `Money in a pot of ${slug}`, shariah,
});
const accounts = [account('islamic-saver', true), account('plain-saver', false)];
const list = () => renderToStaticMarkup(createElement(ProductList, { category: 'savings', products: accounts }));
const names = (html: string) => [...html.matchAll(/<h2><a href="\/savings\/([\w-]+)">/g)].map(([, slug]) => slug);

afterEach(() => saveChoices('savings', NO_CHOICES)); // one test's ticks must not reach the next

test('the list shows the conditions of an account right after its highest rate', () => {
  const [first] = list().split('</article>');
  expect(first).toContain('<dt>Highest rate a year, withdraw any time</dt><dd>Up to 3%</dd></div>'
    + '<div><dt>Conditions for the highest rate</dt><dd>Money in a pot of islamic-saver</dd>');
});

test('ticking Shariah-compliant leaves only such accounts', () => {
  expect(names(list())).toEqual(['islamic-saver', 'plain-saver']);
  saveChoices('savings', { chosen: { shariahOnly: true }, picked: [] }); // what ticking the box does
  const ticked = list();
  expect(ticked).toContain('<input type="checkbox" checked=""/>Shariah-compliant</label>');
  expect(names(ticked)).toEqual(['islamic-saver']);
  expect(ticked).toContain('Showing 1 of 2 accounts');
});
