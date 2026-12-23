import { expect, test } from 'vitest';
import { filterCards, formatRm, parseIncome } from '../src/lib/filter';
import { cards } from './fixtures';

test.each([
  [{ maxAnnualFeeRm: 0 }, 4],
  [{ cashbackOnly: true }, 9],
  [{ travelOnly: true }, 4],
  [{ annualIncomeRm: 36000 }, 8],
  [{ maxAnnualFeeRm: 0, cashbackOnly: true }, 3],
  [{}, 12],
])('filter %o', (filter, count) => {
  expect(filterCards(cards, filter)).toHaveLength(count);
});

test.each([
  ['36,000', 36000],
  ['RM 36000', 36000],
  ['rm36,000', 36000],
  ['0', 0],
  ['', undefined],
  ['-5', undefined],
  ['abc', undefined],
])('amount typed as "%s"', (typed, value) => {
  expect(parseIncome(typed)).toBe(value);
});

test('ringgit amounts are grouped', () => {
  expect(formatRm(150000)).toBe('RM 150,000');
});
