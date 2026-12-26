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
  // Fewer than half: too little to compare. The conditions of a loan's rate only explain the rate, so
  // the design does not count them as one of its details.
  const compared = category.details.filter(({ key }) => key !== 'rateOn');
  expect(compared.filter(({ key }) => product.details[key] !== null).length)
    .toBeGreaterThanOrEqual(compared.length / 2);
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

const loans = seedProducts.filter(({ category }) => category === 'loans');

test('there are five personal loans', () => {
  expect(loans.map(({ slug }) => slug)).toEqual(['maybank-personal-loan', 'cimb-cash-plus',
    'rhb-personal-financing', 'alliance-personal-loan', 'gxbank-flexicredit']);
});

test('every loan has a source, the date of collection and a smallest loan', () => {
  expect(loans).toHaveLength(5);
  for (const { slug, details, sourceName, sourceUrl, asOf } of loans) {
    expect(sourceName, slug).toBeTruthy();
    expect(sourceUrl, slug).toMatch(/^https:\/\//);
    expect(asOf, slug).toBe('2026-12-26');
    expect(details.amountFrom, slug).toBeTypeOf('number');
  }
});

test('a loan never starts above where it ends, and a rate always states its conditions', () => {
  expect(loans).toHaveLength(5);
  for (const { slug, details } of loans) {
    for (const [from, to] of [['rateFrom', 'rateTo'], ['amountFrom', 'amountTo'], ['monthsFrom', 'monthsTo']]) {
      if (details[from] === null || details[to] === null) continue;
      expect(Number(details[from]), `${slug} ${from}`).toBeLessThanOrEqual(Number(details[to]));
    }
    if (details.rateFrom !== null || details.rateTo !== null) expect(details.rateOn, slug).toBeTruthy();
  }
});

test("CIMB's lowest rate says who gets it and until when", () => {
  const cimb = loans.find(({ slug }) => slug === 'cimb-cash-plus');
  expect(cimb?.details.rateOn).toContain('Preferred');
  expect(cimb?.details.rateOn).toContain('31 December 2026');
});

// Its loan page sells both a conventional loan and an Islamic one, so neither answer is supported.
test("Alliance's loan does not say whether it is Shariah-compliant", () => {
  const alliance = loans.find(({ slug }) => slug === 'alliance-personal-loan');
  expect(alliance?.details.shariah).toBeNull();
});

test('no text of a loan speaks of a flat rate', () => {
  expect(loans).toHaveLength(5);
  for (const { slug, name, summary, benefits, details, sourceName, sourceUrl } of loans) {
    const texts = [name, summary, ...benefits, ...Object.values(details), sourceName, sourceUrl];
    expect(texts.join('\n'), slug).not.toMatch(/flat/i);
  }
});

// What is seeded is what the owner could type by hand, so that a later save in admin changes nothing.
test.each(['investments', 'loans'])('every figure of %s reads back unchanged', (slug) => {
  const category = categoryBySlug(slug)!;
  const listed = seedProducts.filter((product) => product.category === slug);
  expect(listed).toHaveLength(5);
  for (const { slug: product, details } of listed) {
    const input = Object.fromEntries(category.details.map((detail) => [detail.key, typed(detail, details[detail.key])]));
    // A text of more than 160 characters is a problem here.
    expect(readDetails(category, input), product).toEqual({ details, problems: [] });
  }
});
