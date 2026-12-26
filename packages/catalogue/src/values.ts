import type { Category, Detail, Details, Value } from './types';

export const UNKNOWN = 'Check with provider';
const DOES_NOT_APPLY = 'Does not apply';
const HIGHEST_AMOUNT = 1_000_000_000; // sen
const HIGHEST_RATE = 10_000; // basis points
const LONGEST_TIME = 600; // months
const LONGEST_TEXT = 160;

/** Sen as "RM 36,000" or "RM 2.50". */
export const showMoney = (sen: number): string =>
  `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: sen % 100 === 0 ? 0 : 2 })}`;

const count = (number: number, unit: string) => `${number} ${unit}${number === 1 ? '' : 's'}`;

/** Months as "6 months", or as "2 years" when they make whole years. */
const showMonths = (months: number): string =>
  months % 12 === 0 ? count(months / 12, 'year') : count(months, 'month');

/** A detail in words. What nobody knows never looks like zero. */
export function show(detail: Detail, details: Details): string {
  if (detail.applies && !detail.applies(details)) return DOES_NOT_APPLY;
  const value = details[detail.key] ?? null;
  if (value === null) return UNKNOWN;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') return value;
  if (value === 0 && detail.zero) return detail.zero;
  if (detail.kind === 'months') return showMonths(value);
  const amount = detail.kind === 'money' ? showMoney(value) : `${value / 100}%`;
  return detail.upTo ? `Up to ${amount}` : amount;
}

/** A value as the owner would type it into the form. */
export function typed(detail: Detail, value: Value): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'string') return value;
  return String(detail.kind === 'months' ? value : value / 100);
}

/** "4.35" becomes 435, from its digits, because multiplying 4.35 by 100 is not exact. */
function hundredths(text: string): number | undefined {
  const [, whole, decimals = ''] = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text) ?? [];
  return whole === undefined ? undefined : Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
}

/** Takes the commas out of "1,200", but not out of "1,20", which is probably a mistake. */
const withoutCommas = (text: string) =>
  /^\d{1,3}(,\d{3})+(\.|$)/.test(text) ? text.replaceAll(',', '') : text;

/** An amount in sen that a visitor typed, such as "36,000" or "RM 36000". */
export const readAmount = (text: string): number | undefined =>
  hundredths(text.replace(/rm|,|\s/gi, ''));

/** Years that a visitor typed, such as "2.5", in months. A comma is refused: "2,5" is not 25. */
export function readYears(text: string): number | undefined {
  const years = hundredths(text.trim());
  return years === undefined ? undefined : (years * 12) / 100;
}

const PROBLEMS: Record<Detail['kind'], string> = {
  money: 'Enter an amount from 0 to 10,000,000, with at most 2 decimals, or leave it empty.',
  rate: 'Enter a number from 0 to 100, with at most 2 decimals, or leave it empty.',
  months: `Enter a whole number of months from 1 to ${LONGEST_TIME}, or leave it empty.`,
  yesNo: 'Choose Yes, No or Not known.',
  text: `Please use ${LONGEST_TEXT} characters or fewer.`,
  choice: 'Choose one of the options, or Not known.',
};

/** Reads one typed value. undefined means that it makes no sense. */
function read({ kind, options }: Detail, text: string): Value | undefined {
  if (text === '') return null;
  if (kind === 'choice') return options?.includes(text) ? text : undefined;
  if (kind === 'text') return text.length <= LONGEST_TEXT ? text : undefined;
  if (kind === 'yesNo') return text === 'yes' || (text === 'no' ? false : undefined);
  if (kind === 'months') {
    const months = /^\d+$/.test(text) ? Number(text) : 0;
    return months >= 1 && months <= LONGEST_TIME ? months : undefined;
  }
  const number = kind === 'money' ? text.replace(/^rm\s*/i, '') : text.replace(/\s*%$/, '');
  const value = hundredths(withoutCommas(number));
  const highest = kind === 'money' ? HIGHEST_AMOUNT : HIGHEST_RATE;
  return value !== undefined && value <= highest ? value : undefined;
}

export interface Problem { field: string; message: string }

/** Turns what the owner typed into the details of a category. Empty means "not known". */
export function readDetails(
  category: Category,
  input: Record<string, string>,
): { details: Details; problems: Problem[] } {
  const details: Details = {};
  const problems: Problem[] = [];
  for (const detail of category.details) {
    const { key, kind } = detail;
    const value = read(detail, (input[key] ?? '').replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim());
    details[key] = value ?? null;
    if (value === undefined) problems.push({ field: key, message: PROBLEMS[kind] });
  }
  return { details, problems };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];

/** "2026-12-25" as "25 December 2026", without a time zone that could move it by a day. */
export function showDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
