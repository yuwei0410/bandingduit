import { type Category, show } from '@bandingduit/catalogue';
import type { Product } from './types';

export const MAX_COMPARE = 3;

/** Turns "a,b,c" from a link into known, unique products, at most MAX_COMPARE of them. */
export function parseCompare(param: string | null, products: Product[]): Product[] {
  const wanted = new Set((param ?? '').split(','));
  return [...wanted]
    .map((slug) => products.find((product) => product.slug === slug))
    .filter((product) => product !== undefined)
    .slice(0, MAX_COMPARE);
}

/** The comparison as words: one row for the provider, each detail and the benefits. */
export function compareRows(
  category: Category,
  products: Product[],
): { label: string; cells: string[] }[] {
  const row = (label: string, cell: (product: Product) => string) =>
    ({ label, cells: products.map(cell) });
  return [
    row('Provider', ({ provider }) => provider),
    ...category.details.map((detail) => row(detail.label, ({ details }) => show(detail, details))),
    row('Benefits', ({ benefits }) => benefits.join('; ')), // benefits have commas of their own
  ];
}
