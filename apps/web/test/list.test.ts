import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { ProductList } from '../src/components/ProductList';
import { NO_CHOICES, saveChoices } from '../src/lib/choices';
import { madeUpAccount, madeUpProvider } from './fixtures';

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
const names = (html: string) => [...html.matchAll(/<h2><a href="\/\w+\/([\w-]+)">/g)].map(([, slug]) => slug);

// One test's choices must not reach the next.
afterEach(() => ['savings', 'investments'].forEach((category) => saveChoices(category, NO_CHOICES)));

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

const providers = [
  madeUpProvider('share-app', { type: 'Trading app' }),
  madeUpProvider('robo', { type: 'Robo-advisor' }),
  madeUpProvider('unsure'),
];
const investments = () => renderToStaticMarkup(
  createElement(ProductList, { category: 'investments', products: providers }));
/** The drop-down as it is when this option, or All, is selected. */
const dropDown = (chosen: string) => '<label>Type<select>' + [['', 'All'], ['Trading app', 'Trading app'],
  ['Robo-advisor', 'Robo-advisor']].map(([value, text]) =>
  `<option value="${value}"${value === chosen ? ' selected=""' : ''}>${text}</option>`).join('')
  + '</select></label>';

test('the type is chosen from a drop-down, which starts at All', () => {
  const html = investments();
  expect(html).toContain(dropDown(''));
  expect(html).not.toContain('<input type="checkbox"/>Type');
  expect(names(html)).toEqual(['share-app', 'robo', 'unsure']);
});

test('choosing a type keeps providers of that type, and those of an unknown one', () => {
  saveChoices('investments', { chosen: { type: 'Robo-advisor' }, picked: [] }); // what choosing it does
  const html = investments();
  expect(html).toContain(dropDown('Robo-advisor'));
  expect(names(html)).toEqual(['robo', 'unsure']);
  expect(html).toContain('Showing 2 of 3 providers');
});

test('a saved type that is not one of the options is ignored', () => {
  saveChoices('investments', { chosen: { type: 'Bank' }, picked: [] });
  const html = investments();
  expect(html).toContain(dropDown(''));
  expect(names(html)).toEqual(['share-app', 'robo', 'unsure']);
});
