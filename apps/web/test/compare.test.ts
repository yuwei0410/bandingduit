import { categoryBySlug } from '@bandingduit/catalogue';
import { expect, test } from 'vitest';
import { compareRows, parseCompare } from '../src/lib/compare';
import { madeUp, products } from './fixtures';

const slugs = (param: string | null) => parseCompare(param, products).map((p) => p.slug);

test('keeps order, drops unknown and repeats, caps at 3', () => {
  expect(slugs('hlb-wise,nope,hlb-wise,rhb-shell-visa,maybank-2-gold,pb-quantum-visa'))
    .toEqual(['hlb-wise', 'rhb-shell-visa', 'maybank-2-gold']);
});

test.each([null, '', ',,,', 'awan-lite,awan-miles'])('nothing selected: %s', (param) => {
  expect(slugs(param)).toEqual([]);
});

const category = categoryBySlug('cards')!;
const known = madeUp('known', {
  annualFee: 0, cashback: 0, travelPerks: false, minIncome: 36_000_00, interest: 1800,
});
const rows = compareRows(category, [known, madeUp('unknown')]);
const cells = (label: string) => rows.find((row) => row.label === label)!.cells;

test('rows are the provider, every detail, then the benefits', () => {
  expect(rows.map(({ label }) => label))
    .toEqual(['Provider', ...category.details.map(({ label }) => label), 'Benefits']);
  expect(cells('Provider')).toEqual(['Demo Bank', 'Demo Bank']);
  expect(cells('Benefits')[0]).toBe('First benefit; Second benefit');
});

test('an unknown figure never looks like zero', () => {
  expect(cells('Annual fee')).toEqual(['No fee', 'Check with provider']);
  expect(cells('Cashback')).toEqual(['None', 'Check with provider']);
  expect(cells('Travel perks')).toEqual(['No', 'Check with provider']);
  expect(cells('Minimum yearly income')).toEqual(['RM 36,000', 'Check with provider']);
  expect(cells('Interest a year')).toEqual(['Up to 18%', 'Check with provider']);
  expect(cells('What earns the highest cashback')).toEqual(['Does not apply', 'Check with provider']);
});
