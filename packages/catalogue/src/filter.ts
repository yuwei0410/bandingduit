import type { Category, Details, Filter } from './types';
import { readAmount } from './values';

/** What a visitor chose, by filter key: a typed amount or option, or whether a box is ticked. */
export type Chosen = Record<string, string | boolean | undefined>;

/** What a drop-down filter offers: the options of its detail. */
export const optionsOf = (category: Category, filter: Filter): string[] =>
  category.details.find(({ key }) => key === filter.detail)?.options ?? [];

/** Keeps a product whose figure is unknown: hiding it would say that it does not fit. */
export function filterProducts<P extends { details: Details }>(
  category: Category,
  products: P[],
  chosen: Chosen,
): P[] {
  return products.filter(({ details }) =>
    category.filters.every(({ key, detail, kind }) => {
      const choice = chosen[key];
      const value = details[detail] ?? null;
      if (!choice || value === null) return true;
      if (kind === 'yes') return value === true;
      if (kind === 'aboveZero') return Number(value) > 0;
      if (kind === 'oneOf') return value === choice;
      const amount = readAmount(String(choice));
      return amount === undefined || Number(value) <= amount;
    }));
}
