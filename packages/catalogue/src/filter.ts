import type { Category, Details, Filter } from './types';
import { readAmount, readYears } from './values';

/** What a visitor chose, by filter key: a typed amount or option, or whether a box is ticked. */
export type Chosen = Record<string, string | boolean | undefined>;

/** What a drop-down filter offers: the options of its detail. */
export const optionsOf = (category: Category, filter: Filter): string[] =>
  category.details.find(({ key }) => key === filter.detail)?.options ?? [];

/** Whether what the visitor typed lies between two figures. An unknown end is not checked. */
function isWithin(category: Category, { detail, detailTo = '' }: Filter, details: Details, text: string) {
  const months = category.details.find(({ key }) => key === detail)?.kind === 'months';
  const wanted = (months ? readYears : readAmount)(text);
  if (wanted === undefined) return true;
  const from = details[detail] ?? null;
  const to = details[detailTo] ?? null;
  return (from === null || wanted >= Number(from)) && (to === null || wanted <= Number(to));
}

/** Keeps a product whose figure is unknown: hiding it would say that it does not fit. */
export function filterProducts<P extends { details: Details }>(
  category: Category,
  products: P[],
  chosen: Chosen,
): P[] {
  return products.filter(({ details }) =>
    category.filters.every((filter) => {
      const { key, detail, kind } = filter;
      const choice = chosen[key];
      if (!choice) return true;
      if (kind === 'within') return isWithin(category, filter, details, String(choice));
      const value = details[detail] ?? null;
      if (value === null) return true;
      if (kind === 'yes') return value === true;
      if (kind === 'aboveZero') return Number(value) > 0;
      if (kind === 'oneOf') return value === choice;
      const amount = readAmount(String(choice));
      return amount === undefined || Number(value) <= amount;
    }));
}
