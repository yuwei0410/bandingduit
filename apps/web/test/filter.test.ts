import { categoryBySlug, filterProducts } from '@bandingduit/catalogue';
import { expect, test } from 'vitest';
import { madeUp } from './fixtures';

const category = categoryBySlug('cards')!;
// Fee and income in sen, cashback in basis points. The last one has no known figure at all.
const card = (slug: string, annualFee: number, cashback: number, travelPerks: boolean, minIncome: number) =>
  madeUp(slug, { annualFee, cashback, travelPerks, minIncome });
const products = [
  card('plain', 0, 0, false, 24_000_00),
  card('saver', 0, 50, false, 36_000_00),
  card('dining', 80_00, 400, false, 36_000_00),
  card('traveller', 350_00, 0, true, 60_000_00),
  card('premium', 500_00, 100, true, 100_000_00),
  madeUp('unknown'),
];

test.each([
  [{ maxFee: '0' }, ['plain', 'saver', 'unknown']],
  [{ cashbackOnly: true }, ['saver', 'dining', 'premium', 'unknown']],
  [{ travelOnly: true }, ['traveller', 'premium', 'unknown']],
  [{ income: '36,000' }, ['plain', 'saver', 'dining', 'unknown']],
  [{ maxFee: 'RM 0', cashbackOnly: true }, ['saver', 'unknown']],
  [{}, ['plain', 'saver', 'dining', 'traveller', 'premium', 'unknown']],
])('filter %o', (chosen, slugs) => {
  expect(filterProducts(category, products, chosen).map(({ slug }) => slug)).toEqual(slugs);
});
