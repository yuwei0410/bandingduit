import type { Card } from './types';

export const MAX_COMPARE = 3;

/** Turns "a,b,c" from a link into known, unique cards, at most MAX_COMPARE of them. */
export function parseCompare(param: string | null, cards: Card[]): Card[] {
  const wanted = new Set((param ?? '').split(','));
  return [...wanted]
    .map((slug) => cards.find((card) => card.slug === slug))
    .filter((card) => card !== undefined)
    .slice(0, MAX_COMPARE);
}
