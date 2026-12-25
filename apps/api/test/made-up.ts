import type { Db } from '../src/db/client';
import { products } from '../src/db/schema';
import { seedBanks, seedCards } from '../src/db/seed-data';
import type { Product } from '../src/products/repo';

const source = {
  sourceName: 'A made-up page', sourceUrl: 'https://example.com/made-up', asOf: '2026-12-01',
};

/** Made-up products, so that correcting a real figure never breaks a test. */
export const madeUpProducts: Product[] = [
  ...seedCards.map((card) => ({
    category: 'cards', slug: card.slug, name: card.name, summary: card.summary, benefits: card.perks,
    provider: seedBanks.find(({ slug }) => slug === card.bank)!.name,
    details: {
      annualFee: card.annualFeeRm * 100, cashback: card.cashbackPercent * 100, cashbackOn: null,
      travelPerks: card.hasTravelPerks, minIncome: card.minAnnualIncomeRm * 100,
      interest: card.interestRatePercent * 100,
    },
    ...source,
  })),
  {
    category: 'cards', slug: 'ombak-mystery', name: 'Ombak Mystery', provider: 'Ombak Demo Bank',
    summary: 'A card about which little is known.', benefits: ['Spending alerts'],
    details: {
      annualFee: null, cashback: 200, cashbackOn: 'Petrol', travelPerks: null, minIncome: null, interest: null,
    },
    ...source,
  },
];

export const seedMadeUp = async (db: Db): Promise<void> => {
  await db.insert(products).values(madeUpProducts);
};
