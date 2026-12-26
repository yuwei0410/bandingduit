import { categoryBySlug, readDetails, typed } from '@bandingduit/catalogue';
import { expect, test } from 'vitest';
import { seedProducts } from '../src/db/seed-products';
import { madeUpCards } from './made-up';

test.each(seedProducts)('$slug can be shown', (product) => {
  const category = categoryBySlug(product.category)!;
  expect(Object.keys(product.details).sort()).toEqual(category.details.map(({ key }) => key).sort());
  for (const { key, kind, options } of category.details) {
    const value = product.details[key];
    if (value === null) continue;
    if (kind === 'yesNo') expect(value, key).toBeTypeOf('boolean');
    else if (kind === 'text') expect((value as string).length, key).toBeLessThanOrEqual(160);
    else if (kind === 'choice') expect(options, key).toContain(value);
    else expect(Number.isInteger(value) && Number(value) >= 0, key).toBe(true);
  }
  // Fewer than half: too little to compare.
  expect(Object.values(product.details).filter((value) => value !== null).length)
    .toBeGreaterThanOrEqual(category.details.length / 2);
  expect(product.sourceUrl).toMatch(/^https:\/\//);
  expect(product.sourceName).toBeTruthy();
  expect(product.asOf).toMatch(/^2026-12-\d\d$/);
  expect(product.summary.length).toBeLessThanOrEqual(200);
  expect(product.benefits.length).toBeGreaterThanOrEqual(1);
  expect(product.benefits.length).toBeLessThanOrEqual(6);
  for (const benefit of product.benefits) expect(benefit.length, benefit).toBeLessThanOrEqual(80);
});

test('web names are unique, and none belongs to a made-up card', () => {
  const slugs = [...seedProducts, ...madeUpCards].map(({ slug }) => slug);
  expect(new Set(slugs).size).toBe(slugs.length);
});

test('there are enough cards, with one without a fee, one with cashback and one for travel', () => {
  const cards = seedProducts.filter(({ category }) => category === 'cards').map(({ details }) => details);
  expect(cards.length).toBeGreaterThanOrEqual(4);
  expect(cards.some(({ annualFee }) => annualFee === 0)).toBe(true);
  expect(cards.some(({ cashback }) => Number(cashback) > 0)).toBe(true);
  expect(cards.some(({ travelPerks }) => travelPerks === true)).toBe(true);
});

const savings = seedProducts.filter(({ category }) => category === 'savings');

test('there are five savings accounts, at least one Shariah-compliant', () => {
  expect(savings).toHaveLength(5);
  expect(savings.some(({ details }) => details.shariah === true)).toBe(true);
});

test('a higher rate always states its conditions', () => {
  const higher = savings.filter(({ details }) => details.highestRate !== null
    && details.highestRate !== details.basicRate);
  expect(higher.length).toBeGreaterThan(0);
  for (const { slug, details } of higher) expect(details.highestRateOn, slug).toBeTruthy();
});

const investments = seedProducts.filter(({ category }) => category === 'investments');

test('there are five investment providers: three trading apps and two robo-advisors', () => {
  expect(investments.map(({ slug }) => slug))
    .toEqual(['moomoo', 'webull', 'rakuten-trade', 'stashaway', 'wahed']);
  const types = investments.map(({ details }) => details.type);
  expect(types.filter((type) => type === 'Trading app')).toHaveLength(3);
  expect(types.filter((type) => type === 'Robo-advisor')).toHaveLength(2);
});

test('every investment provider has a source, the date of collection and the fee that fits its type', () => {
  expect(investments).toHaveLength(5);
  for (const { slug, details, sourceName, sourceUrl, asOf } of investments) {
    expect(sourceName, slug).toBeTruthy();
    expect(sourceUrl, slug).toMatch(/^https:\/\//);
    expect(asOf, slug).toBe('2026-12-26');
    const sharesFees = [details.malaysiaFee, details.usFee];
    if (details.type === 'Trading app') {
      for (const fee of sharesFees) expect(fee, slug).toBeTruthy();
      expect(details.managementFee, slug).toBeNull();
    } else {
      expect(details.managementFee, slug).toBeTruthy();
      expect(sharesFees, slug).toEqual([null, null]);
    }
  }
});

// What is seeded is what the owner could type by hand, so that a later save in admin changes nothing.
test('every investment figure reads back unchanged, with texts of at most 160 characters', () => {
  expect(investments).toHaveLength(5);
  const category = categoryBySlug('investments')!;
  for (const { slug, details } of investments) {
    const input = Object.fromEntries(category.details.map((detail) => [detail.key, typed(detail, details[detail.key])]));
    expect(readDetails(category, input), slug).toEqual({ details, problems: [] });
  }
});
