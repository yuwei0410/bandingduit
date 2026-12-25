// What the website and the API both know about each kind of product. Plain code: no database, no pages.
import { cards } from './cards';
import { savings } from './savings';
import type { Category } from './types';

export * from './filter';
export * from './types';
export * from './values';

/** The categories that visitors see: the menu, the home page, the lists and the Ask box. */
export const CATEGORIES: Category[] = [cards];

// Savings are not listed yet: the API must have the accounts before the website is built from them.
const DESCRIBED: Category[] = [cards, savings];

/** Finds any described category, listed or not. */
export const categoryBySlug = (slug: string): Category | undefined =>
  DESCRIBED.find((category) => category.slug === slug);
