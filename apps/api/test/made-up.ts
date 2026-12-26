import type { Db } from '../src/db/client';
import { products } from '../src/db/schema';
import type { Product } from '../src/products/repo';

const source = {
  sourceName: 'A made-up page', sourceUrl: 'https://example.com/made-up', asOf: '2026-12-01',
};

// The cards of the first version of this demo. None of these banks or cards exists.
const banks: Record<string, string> = {
  pelangi: 'Pelangi Demo Bank', awan: 'Awan Demo Bank', rimba: 'Rimba Demo Bank', ombak: 'Ombak Demo Bank',
};

function card(
  slug: string,
  name: string,
  annualFeeRm: number,
  cashbackPercent: number,
  hasTravelPerks: boolean,
  minAnnualIncomeRm: number,
  interestRatePercent: number,
  summary: string,
  perks: string[],
) {
  const bank = slug.split('-')[0];
  return {
    bank, slug, name, annualFeeRm, cashbackPercent, hasTravelPerks,
    minAnnualIncomeRm, interestRatePercent, summary, perks,
  };
}

export const madeUpCards = [
  card('pelangi-everyday', 'Pelangi Everyday', 0, 0.5, false, 24000, 18,
    'A no-fee card for daily spending, with a small cashback on everything.',
    ['No annual fee', '0.5% cashback on all spending', 'Contactless payments']),
  card('pelangi-cashback-plus', 'Pelangi Cashback Plus', 120, 5, false, 36000, 18,
    'Higher cashback for people who spend on groceries and fuel every month.',
    ['5% cashback on groceries and fuel', 'Monthly cashback statement']),
  card('pelangi-voyager', 'Pelangi Voyager', 350, 0, true, 60000, 15,
    'A travel card with lounge visits and cover for delayed flights.',
    ['4 airport lounge visits a year', 'Travel delay insurance', 'Lower overseas fees']),
  card('awan-lite', 'Awan Lite', 0, 1, false, 24000, 18,
    'A simple first card with flat cashback and no annual fee.',
    ['No annual fee', '1% cashback on all spending']),
  card('awan-dining', 'Awan Dining', 80, 4, false, 36000, 17,
    'Cashback for eating out and food delivery.',
    ['4% cashback on dining', 'Discounts at partner cafes']),
  card('awan-miles', 'Awan Miles', 250, 0, true, 48000, 15,
    'Collect air miles on your spending and redeem them for flights.',
    ['Air miles on all spending', 'Double miles overseas', '2 airport lounge visits a year']),
  card('rimba-green', 'Rimba Green', 0, 2, false, 30000, 17,
    'No-fee cashback for public transport and utility bills.',
    ['No annual fee', '2% cashback on transport and bills']),
  card('rimba-fuel', 'Rimba Fuel', 150, 8, false, 36000, 18,
    'Built for drivers who refuel often.',
    ['8% cashback on petrol', 'Roadside assistance']),
  card('rimba-explorer', 'Rimba Explorer', 500, 1, true, 100000, 15,
    'A premium travel card that also pays a little cashback.',
    ['Unlimited airport lounge visits', 'Travel insurance', '1% cashback on all spending']),
  card('ombak-starter', 'Ombak Starter', 0, 0, false, 24000, 18,
    'A basic card with no fee and no rewards, for building a payment record.',
    ['No annual fee', 'Spending alerts']),
  card('ombak-online', 'Ombak Online', 100, 3, false, 30000, 17,
    'Cashback for online shopping and subscriptions.',
    ['3% cashback on online purchases', 'Virtual card number for safer checkout']),
  card('ombak-signature', 'Ombak Signature', 800, 2, true, 150000, 15,
    'Top-tier benefits for high earners who travel.',
    ['Unlimited airport lounge visits', 'Concierge service', '2% cashback on all spending']),
];

/** Made-up products, so that correcting a real figure never breaks a test. */
export const madeUpProducts: Product[] = [
  ...madeUpCards.map((card) => ({
    category: 'cards', slug: card.slug, name: card.name, summary: card.summary, benefits: card.perks,
    provider: banks[card.bank],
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
