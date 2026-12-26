import { seedProducts } from '../../api/src/db/seed-products';
import type { Product } from '../src/lib/types';

/** The real credit cards, in the shape the API returns them. Tests must not depend on their figures. */
export const products: Product[] = seedProducts.filter(({ category }) => category === 'cards');

/** The real savings accounts, in the same shape. */
export const accounts: Product[] = seedProducts.filter(({ category }) => category === 'savings');

/** The real investment providers, in the same shape. */
export const providers: Product[] = seedProducts.filter(({ category }) => category === 'investments');

/** An invented provider. Whatever is not given is not known. */
export function madeUpProvider(slug: string, details: Product['details'] = {}): Product {
  return {
    ...madeUp(slug),
    category: 'investments',
    details: {
      type: null, minToStart: null, malaysiaFee: null, usFee: null, managementFee: null, markets: null,
      shariahManaged: null, shariahOptions: null, ...details,
    },
  };
}

/** An invented account. Whatever is not given is not known. */
export function madeUpAccount(slug: string, details: Product['details'] = {}): Product {
  return {
    ...madeUp(slug),
    category: 'savings',
    details: {
      basicRate: null, highestRate: null, highestRateOn: null, minToOpen: null, shariah: null, pidm: null,
      ...details,
    },
  };
}

/** An invented product, for tests that depend on a figure. Whatever is not given is not known. */
export function madeUp(slug: string, details: Product['details'] = {}): Product {
  return {
    category: 'cards',
    slug,
    provider: 'Demo Bank',
    name: slug,
    summary: 'Invented for a test.',
    benefits: ['First benefit', 'Second benefit'],
    details: {
      annualFee: null, cashback: null, cashbackOn: null, travelPerks: null, minIncome: null,
      interest: null, ...details,
    },
    sourceName: 'Made up',
    sourceUrl: 'https://example.com',
    asOf: '2026-12-25',
  };
}
