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
