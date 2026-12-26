import { expect, test } from 'vitest';
import {
  CATEGORIES, categoryBySlug, type Details, filterProducts, readAmount, readDetails, show, showDate, typed,
} from '../src/index';

const cards = categoryBySlug('cards')!;
const savings = categoryBySlug('savings')!;
const investments = categoryBySlug('investments')!;
const loans = categoryBySlug('loans')!;
const shown = (key: string, details: Details, category = cards) =>
  show(category.details.find((detail) => detail.key === key)!, details);

test('each category has its own address and complete filters', () => {
  const described = [...CATEGORIES, loans];
  expect(new Set(described.map(({ slug }) => slug)).size).toBe(described.length);
  for (const { details, filters, orderForAi } of described) {
    const keys = details.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining([orderForAi, ...filters.map(({ detail }) => detail)]));
    for (const detail of details.filter(({ kind }) => kind === 'choice')) {
      expect(detail.options?.length, detail.key).toBeGreaterThan(0);
    }
    for (const filter of filters.filter(({ kind }) => kind === 'oneOf')) {
      expect(details.find(({ key }) => key === filter.detail)?.kind, filter.key).toBe('choice');
    }
    for (const filter of filters.filter(({ kind }) => kind === 'within')) {
      const kindOf = (wanted?: string) => details.find(({ key }) => key === wanted)?.kind;
      expect(kindOf(filter.detailTo), filter.key).toBeDefined();
      expect(kindOf(filter.detailTo), filter.key).toBe(kindOf(filter.detail));
    }
  }
  expect(categoryBySlug('nope')).toBeUndefined();
});

test('cards, savings accounts and investments are listed, in that order', () => {
  expect(CATEGORIES.map(({ slug }) => slug)).toEqual(['cards', 'savings', 'investments']);
  for (const category of CATEGORIES) expect(categoryBySlug(category.slug)).toBe(category);
});

test('personal loans are described, but not listed yet', () => {
  expect(loans).toMatchObject({
    slug: 'loans', name: 'Personal loans', one: 'loan', many: 'loans', orderForAi: 'rateFrom',
  });
  expect(CATEGORIES).not.toContain(loans);
});

test('loans are compared on these details and filters', () => {
  expect(loans.details.map(({ key, label, kind, inList }) => [key, label, kind, inList])).toEqual([
    ['rateFrom', 'Effective rate a year, from', 'rate', true],
    ['rateTo', 'Effective rate a year, up to', 'rate', true],
    ['rateOn', 'Conditions for these rates', 'text', true],
    ['amountFrom', 'Smallest loan', 'money', false],
    ['amountTo', 'Largest loan', 'money', true],
    ['monthsFrom', 'Shortest repayment time', 'months', false],
    ['monthsTo', 'Longest repayment time', 'months', true],
    ['minIncome', 'Minimum yearly income', 'money', true],
    ['shariah', 'Shariah-compliant', 'yesNo', true],
  ]);
  // The conditions count whenever they are known or not: no rule may hide them.
  expect(loans.details.filter(({ applies }) => applies)).toEqual([]);
  expect(loans.filters).toEqual([
    { key: 'amount', label: 'Amount you want to borrow (RM)', detail: 'amountFrom', detailTo: 'amountTo', kind: 'within' },
    { key: 'years', label: 'Years to repay', detail: 'monthsFrom', detailTo: 'monthsTo', kind: 'within' },
    { key: 'income', label: 'Your yearly income (RM)', detail: 'minIncome', kind: 'atMostTyped' },
  ]);
});

test.each([
  [1, '1 month'], [6, '6 months'], [12, '1 year'], [18, '18 months'], [24, '2 years'], [60, '5 years'],
  [null, 'Check with provider'],
])('loans: a repayment time of %s months is shown as %s', (months, text) => {
  expect(shown('monthsTo', { monthsTo: months }, loans)).toBe(text);
});

test.each([['1', 1], ['6', 6], ['12', 12], [' 60 ', 60], ['600', 600], ['', null]])(
  'loans: %j months are read as %s and typed back', (text, months) => {
    const { details, problems } = readDetails(loans, { monthsFrom: text });
    expect(problems).toEqual([]);
    expect(details.monthsFrom).toBe(months);
    expect(typed(loans.details.find(({ key }) => key === 'monthsFrom')!, details.monthsFrom)).toBe(text.trim());
  },
);

test.each(['0', '601', '2.5', '-6', '1e2', 'six', '6 months', '1,0'])('loans: %j is not a number of months', (text) => {
  const { details, problems } = readDetails(loans, { monthsTo: text });
  expect(problems).toEqual([
    { field: 'monthsTo', message: 'Enter a whole number of months from 1 to 600, or leave it empty.' },
  ]);
  expect(details.monthsTo).toBeNull();
});

/** Loans with these two ends of an amount or a time, and which of them the typed text keeps. */
const kept = (filter: 'amount' | 'years', ends: [number | null, number | null][], text: string) => {
  const [from, to] = filter === 'amount' ? ['amountFrom', 'amountTo'] : ['monthsFrom', 'monthsTo'];
  const all = ends.map(([low, high]) => ({ details: { [from]: low, [to]: high } }));
  return filterProducts(loans, all, { [filter]: text }).map((loan) => all.indexOf(loan));
};

// RM 5,000 to RM 100,000, then the same with the top, the bottom and both unknown.
const AMOUNTS: [number | null, number | null][] =
  [[500_000, 10_000_000], [500_000, null], [null, 10_000_000], [null, null]];

test.each([
  ['4,999.99', [2, 3]], ['5000', [0, 1, 2, 3]], ['RM 50,000', [0, 1, 2, 3]], ['100,000', [0, 1, 2, 3]],
  ['100000.01', [1, 3]], ['0', [2, 3]], ['', [0, 1, 2, 3]], ['abc', [0, 1, 2, 3]], ['-5', [0, 1, 2, 3]],
])('loans: the amount %j keeps what it fits and what is unknown', (text, expected) => {
  expect(kept('amount', AMOUNTS, text)).toEqual(expected);
});

// 6 months to 5 years, then the same with the longest, the shortest and both unknown, then 2 years and up.
const TIMES: [number | null, number | null][] = [[6, 60], [6, null], [null, 60], [null, null], [24, 84]];

test.each([
  ['0.4', [2, 3]], ['0.5', [0, 1, 2, 3]], [' 0.5 ', [0, 1, 2, 3]], ['2', [0, 1, 2, 3, 4]],
  ['2.5', [0, 1, 2, 3, 4]], ['5', [0, 1, 2, 3, 4]], ['5.01', [1, 3, 4]], ['7', [1, 3, 4]], ['7.01', [1, 3]],
])('loans: %j years keep what they fit and what is unknown', (text, expected) => {
  expect(kept('years', TIMES, text)).toEqual(expected);
});

// "2,5" must not become 25 years.
test.each(['', 'abc', '2,5', '-1', '5 years', 'RM 5', '1e1'])('loans: %j years filter nothing', (text) => {
  expect(kept('years', TIMES, text)).toEqual([0, 1, 2, 3, 4]);
});

test('loans: your income keeps loans that ask no more than it, and unknown ones', () => {
  const all = [2400000, null, 6000000].map((minIncome) => ({ details: { minIncome } }));
  expect(filterProducts(loans, all, { income: '24,000' })).toEqual([all[0], all[1]]);
});

test('loans: every filter must fit at the same time', () => {
  const all = [
    { details: { amountFrom: 500_000, amountTo: 1_000_000, monthsFrom: 6, monthsTo: 12 } },
    { details: { amountFrom: 500_000, amountTo: 1_000_000, monthsFrom: 24, monthsTo: 60 } },
  ];
  expect(filterProducts(loans, all, { amount: '6000', years: '3' })).toEqual([all[1]]);
});

test('investments are compared as providers, with two details kept off the list', () => {
  expect(investments).toMatchObject({
    slug: 'investments', name: 'Investments', one: 'provider', many: 'providers', orderForAi: 'minToStart',
  });
  expect(investments.details.filter(({ inList }) => !inList).map(({ key }) => key))
    .toEqual(['markets', 'shariahOptions']);
});

const FEES = ['malaysiaFee', 'usFee', 'managementFee'];
const NOT_APPLY = 'Does not apply';
const CHECK = 'Check with provider';
test.each([
  ['Trading app', [CHECK, CHECK, NOT_APPLY]],
  ['Robo-advisor', [NOT_APPLY, NOT_APPLY, CHECK]],
  [null, [CHECK, CHECK, CHECK]],
])('investments: with the type %j, unknown fees are shown as %j', (type, texts) => {
  expect(FEES.map((key) => shown(key, { type }, investments))).toEqual(texts);
});

test.each([
  ['type', 'Robo-advisor', 'Robo-advisor'], ['minToStart', 0, 'No minimum'], ['minToStart', 10000, 'RM 100'],
  ['managementFee', '0.8% a year', '0.8% a year'], ['shariahManaged', false, 'No'],
])('investments: %s %j is shown as %j', (key, value, text) => {
  expect(shown(key, { [key]: value }, investments)).toBe(text);
});

test.each(['Trading app', 'Robo-advisor', ''])('the type %j is accepted and typed back unchanged', (text) => {
  const { details, problems } = readDetails(investments, { type: text });
  expect(problems).toEqual([]);
  expect(details.type).toBe(text || null);
  expect(typed(investments.details.find(({ key }) => key === 'type')!, details.type)).toBe(text);
});

test('a type that is not one of the options is refused', () => {
  const { details, problems } = readDetails(investments, { type: 'Bank' });
  expect(problems).toEqual([{ field: 'type', message: 'Choose one of the options, or Not known.' }]);
  expect(details.type).toBeNull();
});

test('the type keeps what matches and what is unknown, and everything when none is chosen', () => {
  const providers = ['Trading app', 'Robo-advisor', null].map((type) => ({ details: { type } }));
  expect(filterProducts(investments, providers, { type: 'Trading app' })).toEqual([providers[0], providers[2]]);
  expect(filterProducts(investments, providers, { type: 'Robo-advisor' })).toEqual([providers[1], providers[2]]);
  expect(filterProducts(investments, providers, { type: '' })).toEqual(providers);
  expect(filterProducts(investments, providers, {})).toEqual(providers);
});

test('the managed Shariah portfolio box keeps providers that have one and unknown ones', () => {
  const providers = [true, false, null].map((shariahManaged) => ({ details: { shariahManaged } }));
  expect(filterProducts(investments, providers, { shariahManaged: true })).toEqual([providers[0], providers[2]]);
});

test.each([
  ['basicRate', 205, '2.05%'], ['basicRate', 25, '0.25%'], ['highestRate', 400, 'Up to 4%'],
  ['minToOpen', 0, 'No minimum'],
])('savings: %s %s is shown as %s', (key, value, text) => {
  expect(shown(key, { [key]: value }, savings)).toBe(text);
});

test.each([
  [25, 25, null, 'Does not apply'],
  [null, null, null, 'Check with provider'],
  [25, 300, 'Money in a Savings Pot', 'Money in a Savings Pot'],
  // Only one rate known: they are not known to be the same, so the conditions still count.
  [null, 300, 'Money in a Savings Pot', 'Money in a Savings Pot'],
  [null, 300, null, 'Check with provider'],
  [25, null, 'Money in a Savings Pot', 'Money in a Savings Pot'],
  [25, null, null, 'Check with provider'],
])('with a basic rate of %s and a highest rate of %s, the conditions %j are shown as %s', (
  basicRate, highestRate, highestRateOn, text,
) => {
  expect(shown('highestRateOn', { basicRate, highestRate, highestRateOn }, savings)).toBe(text);
});

test('the amount to open an account keeps what fits and what is unknown', () => {
  const accounts = [100, 2000, null, 2001].map((minToOpen) => ({ details: { minToOpen } }));
  expect(filterProducts(savings, accounts, { canPutIn: '20' })).toEqual(accounts.slice(0, 3));
});

test('the Shariah box keeps Shariah accounts and unknown ones', () => {
  const accounts = [true, false, null].map((shariah) => ({ details: { shariah } }));
  expect(filterProducts(savings, accounts, { shariahOnly: true })).toEqual([accounts[0], accounts[2]]);
});

test.each([
  ['annualFee', 0, 'No fee'], ['annualFee', 19500, 'RM 195'], ['annualFee', 16960, 'RM 169.60'],
  ['annualFee', null, 'Check with provider'], ['cashback', 0, 'None'], ['cashback', 20, 'Up to 0.2%'],
  ['cashback', null, 'Check with provider'], ['travelPerks', false, 'No'], ['travelPerks', true, 'Yes'],
  ['minIncome', 3600000, 'RM 36,000'], ['minIncome', 15000000, 'RM 150,000'], ['interest', 1799, 'Up to 17.99%'],
])('%s %s is shown as %s', (key, value, text) => expect(shown(key, { [key]: value })).toBe(text));

test('a detail nobody filled in is unknown, not zero', () => {
  expect(shown('annualFee', {})).toBe('Check with provider');
});

test('without cashback, what earns it does not apply', () => {
  expect(shown('cashbackOn', { cashback: 0, cashbackOn: null })).toBe('Does not apply');
  expect(shown('cashbackOn', { cashback: null, cashbackOn: null })).toBe('Check with provider');
  expect(shown('cashbackOn', { cashback: 500, cashbackOn: 'Petrol' })).toBe('Petrol');
});

test('typed amounts are understood', () => {
  const { details, problems } = readDetails(cards, {
    annualFee: 'RM 2.50', minIncome: '36,000', interest: '18%', cashback: '0.03', cashbackOn: ' Petrol  only ',
    travelPerks: 'yes',
  });
  expect(problems).toEqual([]);
  expect(details).toEqual({
    annualFee: 250, minIncome: 3600000, interest: 1800, cashback: 3, cashbackOn: 'Petrol only', travelPerks: true,
  });
});

test('rates and amounts are exact', () => {
  const { details } = readDetails(cards, { cashback: '4.35', interest: '17.99', annualFee: '1215.09' });
  expect(details).toMatchObject({ cashback: 435, interest: 1799, annualFee: 121509 });
});

test('empty stays unknown', () => {
  const { details, problems } = readDetails(cards, { annualFee: ' ', travelPerks: '' });
  expect(problems).toEqual([]);
  expect(Object.keys(details)).toEqual(cards.details.map(({ key }) => key));
  expect(Object.values(details)).toEqual(Array(6).fill(null));
});

const AMOUNT = 'Enter an amount from 0 to 10,000,000, with at most 2 decimals, or leave it empty.';
const RATE = 'Enter a number from 0 to 100, with at most 2 decimals, or leave it empty.';
test.each([
  ['annualFee', 'abc', AMOUNT], ['annualFee', '-1', AMOUNT], ['annualFee', '1.234', AMOUNT],
  ['annualFee', '10,000,001', AMOUNT], ['annualFee', '1,20', AMOUNT], ['annualFee', '18%', AMOUNT],
  ['interest', '101', RATE], ['interest', '100.01', RATE], ['interest', '1.234', RATE], ['interest', 'RM 5', RATE],
  ['travelPerks', 'maybe', 'Choose Yes, No or Not known.'],
  ['travelPerks', 'constructor', 'Choose Yes, No or Not known.'],
  ['cashbackOn', 'x'.repeat(161), 'Please use 160 characters or fewer.'],
])('%s refuses %s', (key, text, message) => {
  const { details, problems } = readDetails(cards, { [key]: text });
  expect(problems).toEqual([{ field: key, message }]);
  expect(details[key]).toBeNull();
});

test('what the form shows gives the same value again', () => {
  const values: Details[] = [
    { annualFee: 16960, cashback: 435, cashbackOn: 'Petrol', travelPerks: false, minIncome: 1_000_000_000, interest: 0 },
    { annualFee: 0, cashback: 3, cashbackOn: null, travelPerks: true, minIncome: 5, interest: 10_000 },
    { annualFee: null, cashback: null, cashbackOn: null, travelPerks: null, minIncome: null, interest: null },
  ];
  for (const details of values) {
    const text = Object.fromEntries(cards.details.map((detail) => [detail.key, typed(detail, details[detail.key])]));
    expect(readDetails(cards, text)).toEqual({ details, problems: [] });
  }
});

const products = [
  { details: { annualFee: null, minIncome: 2400000, cashback: 0, travelPerks: null } },
  { details: { annualFee: 0, minIncome: null, cashback: null, travelPerks: false } },
  { details: { annualFee: 19500, minIncome: 6000000, cashback: 500, travelPerks: true } },
];
test.each([
  [{}, [0, 1, 2]], [{ maxFee: '100' }, [0, 1]], [{ maxFee: 'RM 195' }, [0, 1, 2]], [{ income: '24,000' }, [0, 1]],
  [{ income: '23999.99' }, [1]], [{ cashbackOnly: true }, [1, 2]], [{ travelOnly: true }, [0, 2]],
  [{ cashbackOnly: false, travelOnly: false, maxFee: '', income: '' }, [0, 1, 2]],
  [{ maxFee: 'abc' }, [0, 1, 2]], [{ cashbackOnly: true, income: '24000' }, [1]],
])('the filters %j keep what fits and what is unknown', (chosen, kept) => {
  expect(filterProducts(cards, products, chosen)).toEqual(kept.map((index) => products[index]));
});

test('visitors may type amounts in several ways', () => {
  expect(['36000', '36,000', 'RM 36000', ' rm36,000.50 '].map(readAmount)).toEqual([3600000, 3600000, 3600000, 3600050]);
  expect(['rm36,000', '0'].map(readAmount)).toEqual([3600000, 0]);
  for (const text of ['', 'abc', '-5', '1e9', 'RM']) expect(readAmount(text)).toBeUndefined();
});

test('dates are written out', () => {
  expect(showDate('2026-12-25')).toBe('25 December 2026');
  expect(showDate('2026-01-02')).toBe('2 January 2026');
});
