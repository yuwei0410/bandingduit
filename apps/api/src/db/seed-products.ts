import type { Details } from '@bandingduit/catalogue';

// Real products. Every figure here is listed with its source in docs/figures. Never add one that is not:
// null means "not known", and the site then says "Check with provider".
export interface SeedProduct {
  category: string;
  slug: string;
  provider: string;
  name: string;
  summary: string;
  benefits: string[];
  /** Money in sen, rates in basis points. */
  details: Details;
  sourceName: string;
  sourceUrl: string;
  asOf: string;
}

export const seedProducts: SeedProduct[] = [
  {
    category: 'cards',
    slug: 'maybank-2-gold',
    provider: 'Maybank',
    name: 'Maybank 2 Gold',
    summary: 'Two cards without an annual fee: an American Express with weekend cashback, and a Visa.',
    benefits: [
      '5% weekend cashback with the American Express card, up to RM 50 a month',
      '5 TreatsPoints for every RM 1 on weekdays with the American Express card',
      'No annual fee for principal and supplementary cards',
    ],
    details: {
      annualFee: 0,
      cashback: 500,
      cashbackOn: 'Most weekend spending on the American Express card, up to RM 50 a month',
      travelPerks: null,
      minIncome: 30_000_00,
      interest: null,
    },
    sourceName: 'Maybank, Maybank 2 Gold Cards',
    sourceUrl: 'https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/cards/credit/maybank_2_gold_card.page',
    asOf: '2026-12-25',
  },
  {
    category: 'cards',
    slug: 'pb-quantum-visa',
    provider: 'Public Bank',
    name: 'PB Quantum Visa',
    summary: 'A card without an annual fee that pays a little cashback on larger contactless payments.',
    benefits: [
      '1% cashback on contactless payments of RM 100 or more, up to RM 20 a month',
      'VIP Points on other spending',
      'No annual fee for life',
    ],
    details: {
      annualFee: 0,
      cashback: 100,
      cashbackOn: 'Contactless payments of RM 100 or more, up to RM 20 a month',
      travelPerks: null,
      minIncome: 36_000_00,
      interest: 1800,
    },
    sourceName: 'Public Bank, PB Quantum Credit Cards',
    sourceUrl: 'https://www.pbebank.com/en/cards/our-cards/pb-quantum-credit-cards-2/',
    asOf: '2026-12-25',
  },
  {
    category: 'cards',
    slug: 'cimb-travel-platinum',
    provider: 'CIMB',
    name: 'CIMB Travel Platinum',
    summary: 'A travel card without an annual fee, with airport lounge visits and points on travel spending.',
    benefits: [
      'Up to 4 airport lounge visits a year, with conditions',
      '5 points for every RM 1 spent overseas, on airlines and duty-free',
      'Travel insurance',
      'No annual fee',
    ],
    details: {
      annualFee: 0,
      cashback: null,
      cashbackOn: null,
      travelPerks: true,
      minIncome: 24_000_00,
      interest: 1800,
    },
    sourceName: 'CIMB, Travel Platinum Credit Card',
    sourceUrl: 'https://www.cimb.com.my/en/personal/day-to-day-banking/cards/credit-card/cimb-travel-platinum-credit-card.html',
    asOf: '2026-12-25',
  },
  {
    category: 'cards',
    slug: 'rhb-shell-visa',
    provider: 'RHB',
    name: 'RHB Shell Visa',
    summary: 'A cashback card for drivers who refuel at Shell stations.',
    benefits: [
      'Up to 12% cashback on petrol at Shell, up to RM 30 a month',
      'Up to 5% on groceries, online spending, e-wallets and bills, with limits',
      'No annual fee in the first year, later waived with 24 purchases a year',
    ],
    details: {
      annualFee: null,
      cashback: 1200,
      cashbackOn: 'Petrol at Shell, up to RM 30 a month, if you spend over RM 3,000 in the month',
      travelPerks: null,
      minIncome: 24_000_00,
      interest: null,
    },
    sourceName: 'RHB, Shell Visa Credit Card',
    sourceUrl: 'https://www.rhbgroup.com/personal/cards/credit-cards/rhb-shell-visa-credit-card/index.html',
    asOf: '2026-12-25',
  },
  {
    category: 'cards',
    slug: 'hlb-wise',
    provider: 'Hong Leong Bank',
    name: 'HLB WISE',
    summary: 'A cashback card for people who spend at least RM 1,000 a month on it.',
    benefits: [
      '15% cashback on weekend dining, up to RM 20 a month',
      '10% on weekend groceries and petrol, up to RM 15 a month each',
      'First-year fee waived if you use the card within 60 days',
    ],
    details: {
      annualFee: 160_00,
      cashback: 1500,
      cashbackOn: 'Weekend dining, up to RM 20 a month, if you spend at least RM 1,000 in the month',
      travelPerks: null,
      minIncome: 24_000_00,
      interest: 1800,
    },
    sourceName: 'Hong Leong Bank, Wise Card',
    sourceUrl: 'https://www.hlb.com.my/en/personal-banking/credit-cards/cash-back/wise-card.html',
    asOf: '2026-12-25',
  },
];
