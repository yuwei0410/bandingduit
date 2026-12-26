// What the website and the API both know about each kind of product. Plain code: no database, no pages.
import { cards } from './cards';
import { investments } from './investments';
import { savings } from './savings';
import type { Category } from './types';

export * from './filter';
export * from './types';
export * from './values';

/**
 * Every kind of product on the site, in the order of the menu. The pages, the callback form, the admin
 * and the Ask box all follow this list.
 */
export const CATEGORIES: Category[] = [cards, savings, investments];

/** Finds a category by its web address. */
export const categoryBySlug = (slug: string): Category | undefined =>
  CATEGORIES.find((category) => category.slug === slug);
