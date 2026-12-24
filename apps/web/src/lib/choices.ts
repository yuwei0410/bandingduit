import { parseCompare } from './compare';
import type { Card } from './types';

export const NO_FILTERS = { maxFee: '', income: '', cashbackOnly: false, travelOnly: false };
export const NO_CHOICES = { ...NO_FILTERS, picked: [] as string[] };
export type Choices = typeof NO_CHOICES;
type Unchecked = { [Key in keyof Choices]?: unknown } | null;

/** Reads saved choices. Anything damaged, or a card that is no longer listed, is ignored. */
export function readChoices(saved: string, cards: Card[]): Choices {
  let data: Unchecked = null;
  try {
    data = JSON.parse(saved) as Unchecked;
  } catch {
    // Nothing saved yet, or damaged.
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const picked = Array.isArray(data?.picked) ? data.picked.join(',') : '';
  return {
    maxFee: text(data?.maxFee),
    income: text(data?.income),
    cashbackOnly: data?.cashbackOnly === true,
    travelOnly: data?.travelOnly === true,
    picked: parseCompare(picked, cards).map((card) => card.slug),
  };
}

/**
 * Remembers choices in this browser tab only, so going back keeps them.
 * They stay out of the web address because they can include the visitor's income.
 */
const KEY = 'card-choices';
const listeners = new Set<() => void>();
let current: string | undefined;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function savedChoices(): string {
  if (current === undefined) {
    try {
      current = sessionStorage.getItem(KEY) ?? '';
    } catch {
      current = ''; // The browser blocks storage: remember until the page is reloaded.
    }
  }
  return current;
}

export function saveChoices(choices: Choices) {
  current = JSON.stringify(choices);
  try {
    sessionStorage.setItem(KEY, current);
  } catch {
    // Same as above.
  }
  listeners.forEach((listener) => listener());
}
