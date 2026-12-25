import { categoryBySlug } from '@bandingduit/catalogue';
import { expect, test } from 'vitest';
import { seedCards } from '../src/db/seed-data';
import { seedProducts } from '../src/db/seed-products';

test.each(seedProducts)('$slug can be shown', (product) => {
  const category = categoryBySlug(product.category)!;
  expect(Object.keys(product.details).sort()).toEqual(category.details.map(({ key }) => key).sort());
  for (const { key, kind } of category.details) {
    const value = product.details[key];
    if (value === null) continue;
    if (kind === 'yesNo') expect(value, key).toBeTypeOf('boolean');
    else if (kind === 'text') expect((value as string).length, key).toBeLessThanOrEqual(160);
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
  const slugs = [...seedProducts, ...seedCards].map(({ slug }) => slug);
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
