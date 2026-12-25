import type { Details } from '@bandingduit/catalogue';

/** A product of any category, as the API answers it. */
export interface Product {
  category: string;
  slug: string;
  provider: string;
  name: string;
  summary: string;
  benefits: string[];
  details: Details;
  sourceName: string;
  sourceUrl: string;
  asOf: string;
}

/** The old card shape, which the callback form and admin still use. */
export interface Card {
  slug: string;
  name: string;
  bank: { slug: string; name: string };
  annualFeeRm: number;
  cashbackPercent: number;
  hasTravelPerks: boolean;
  minAnnualIncomeRm: number;
  interestRatePercent: number;
  summary: string;
  perks: string[];
}

export interface Guide {
  slug: string;
  title: string;
  summary: string;
  body: string;
}
