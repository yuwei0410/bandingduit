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
  {
    category: 'savings',
    slug: 'gxbank-gx-account',
    provider: 'GXBank',
    name: 'GXBank GX Account',
    summary: 'A digital bank account that pays the same rate on its main balance and Savings Pockets.',
    benefits: [
      'Interest is worked out daily',
      'No fees and no minimum balance',
      'Bonus Pocket: up to 3.8% a year if the money stays in for 6 months',
    ],
    details: {
      basicRate: 200,
      highestRate: 200,
      highestRateOn: null,
      minToOpen: 20_00,
      shariah: false,
      pidm: true,
    },
    sourceName: 'GXBank, GXBank Savings Account',
    sourceUrl: 'https://gxbank.my/savings-account',
    asOf: '2026-12-25',
  },
  {
    category: 'savings',
    slug: 'aeon-bank-savings-account-i',
    provider: 'AEON Bank',
    name: 'AEON Bank Savings Account-i',
    summary: 'A Shariah-compliant digital bank account with a promotional rate on its Savings Pots.',
    benefits: [
      'Up to 20 Savings Pots',
      'Profit is worked out daily and paid at the end of the month',
    ],
    details: {
      basicRate: 25,
      highestRate: 300,
      highestRateOn: 'Money in a Savings Pot. A promotion from 1 September 2026 to 28 February 2027; the usual Savings Pot rate is 0.25%',
      minToOpen: 1_00,
      shariah: true,
      pidm: true,
    },
    sourceName: 'AEON Bank, Deposit',
    sourceUrl: 'https://www.aeonbank.com.my/deposit',
    asOf: '2026-12-25',
  },
  {
    category: 'savings',
    slug: 'boost-bank-savings-account',
    provider: 'Boost Bank',
    name: 'Boost Bank Savings Account',
    summary: 'A digital bank account with a higher rate on money kept in Savings Jars.',
    benefits: [
      'Interest is worked out daily',
      'Up to 8 Savings Jars',
    ],
    details: {
      basicRate: 250,
      highestRate: 300,
      highestRateOn: 'Money in a Savings Jar',
      minToOpen: 1_00,
      shariah: false,
      pidm: true,
    },
    sourceName: 'Boost Bank, Digital Savings Account',
    sourceUrl: 'https://myboostbank.co/savings-account',
    asOf: '2026-12-25',
  },
  {
    category: 'savings',
    slug: 'ryt-bank-savings-account',
    provider: 'Ryt Bank',
    name: 'Ryt Bank Savings Account',
    summary: 'A digital bank account whose Save Pockets can earn a bonus rate for a limited time.',
    benefits: [
      'Interest is worked out daily',
      'The bonus is first come, first served, up to a total deposit limit',
    ],
    details: {
      basicRate: 205,
      highestRate: 400,
      highestRateOn: 'First RM 20,000 in Save Pockets. 5 qualifying payments of RM 10 or more, one a day, unlock 30 days. Until 1 February 2027',
      minToOpen: 1_00,
      shariah: false,
      pidm: true,
    },
    sourceName: 'Ryt Bank, Savings Account',
    sourceUrl: 'https://www.rytbank.my/savings-account',
    asOf: '2026-12-25',
  },
  {
    category: 'savings',
    slug: 'maybank-basic-savings-account',
    provider: 'Maybank',
    name: 'Maybank Basic Savings Account',
    summary: 'A basic account from a traditional bank, without service or maintenance charges.',
    benefits: [
      'No service or maintenance charges',
      'The same rate on every balance',
    ],
    details: {
      basicRate: 25,
      highestRate: 25,
      highestRateOn: null,
      minToOpen: 20_00,
      shariah: false,
      pidm: true,
    },
    sourceName: 'Maybank, Basic Savings Account',
    sourceUrl: 'https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/accounts/savings/basic_savings_account.page',
    asOf: '2026-12-25',
  },
];
