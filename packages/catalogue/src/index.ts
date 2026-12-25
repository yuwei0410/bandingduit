// What the website and the API both know about each kind of product. Plain code: no database, no pages.
import { cards } from './cards';
import type { Category } from './types';

export * from './filter';
export * from './types';
export * from './values';

export const CATEGORIES: Category[] = [cards];

export const categoryBySlug = (slug: string): Category | undefined =>
  CATEGORIES.find((category) => category.slug === slug);
