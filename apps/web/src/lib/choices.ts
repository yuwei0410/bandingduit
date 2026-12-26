import { type Category, type Chosen, optionsOf } from '@bandingduit/catalogue';
import { parseCompare } from './compare';
import type { Product } from './types';

/** What a visitor has filled in under the filters, and ticked to compare. */
export interface Choices {
  chosen: Chosen;
  picked: string[];
}

export const NO_CHOICES: Choices = { chosen: {}, picked: [] };

type Unchecked = { chosen?: Record<string, unknown> | null; picked?: unknown } | null;

/** Reads saved choices. Anything damaged, or a product that is no longer listed, is ignored. */
export function readChoices(saved: string, category: Category, products: Product[]): Choices {
  let data: Unchecked = null;
  try {
    data = JSON.parse(saved) as Unchecked;
  } catch {
    // Nothing saved yet, or damaged.
  }
  const chosen: Chosen = {};
  for (const filter of category.filters) {
    const value = data?.chosen?.[filter.key];
    const fits = filter.kind === 'atMostTyped' ? typeof value === 'string'
      : filter.kind === 'oneOf' ? optionsOf(category, filter).includes(value as string)
        : value === true;
    if (fits) chosen[filter.key] = value as string | boolean;
  }
  const picked = Array.isArray(data?.picked) ? data.picked.join(',') : '';
  return { chosen, picked: parseCompare(picked, products).map(({ slug }) => slug) };
}

/**
 * Remembers choices in this browser tab only, one set for each category, so going back keeps them.
 * They stay out of the web address because they can include the visitor's income.
 */
const listeners = new Set<() => void>();
const current = new Map<string, string>();
const key = (category: string) => `choices:${category}`;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function savedChoices(category: string): string {
  let saved = current.get(category);
  if (saved === undefined) {
    try {
      saved = sessionStorage.getItem(key(category)) ?? '';
    } catch {
      saved = ''; // The browser blocks storage: remember until the page is reloaded.
    }
    current.set(category, saved);
  }
  return saved;
}

export function saveChoices(category: string, choices: Choices) {
  const saved = JSON.stringify(choices);
  current.set(category, saved);
  try {
    sessionStorage.setItem(key(category), saved);
  } catch {
    // Same as above.
  }
  listeners.forEach((listener) => listener());
}
