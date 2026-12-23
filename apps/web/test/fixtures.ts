import { seedBanks, seedCards } from '../../api/src/db/seed-data';
import type { Card } from '../src/lib/types';

/** The demo catalogue, in the shape the API returns it. */
export const cards: Card[] = seedCards.map(({ bank, ...card }) => ({
  ...card,
  bank: seedBanks.find((b) => b.slug === bank)!,
}));
