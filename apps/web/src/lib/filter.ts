import type { Card } from './types';

export interface CardFilter {
  maxAnnualFeeRm?: number;
  cashbackOnly?: boolean;
  travelOnly?: boolean;
  annualIncomeRm?: number;
}

export function filterCards(cards: Card[], filter: CardFilter): Card[] {
  const { maxAnnualFeeRm, cashbackOnly, travelOnly, annualIncomeRm } = filter;
  return cards.filter(
    (card) =>
      (maxAnnualFeeRm === undefined || card.annualFeeRm <= maxAnnualFeeRm) &&
      (!cashbackOnly || card.cashbackPercent > 0) &&
      (!travelOnly || card.hasTravelPerks) &&
      (annualIncomeRm === undefined || card.minAnnualIncomeRm <= annualIncomeRm),
  );
}

/** Reads an amount such as "36,000" or "RM 36000". Returns undefined if it is not one. */
export function parseIncome(input: string): number | undefined {
  const cleaned = input.replace(/rm|,|\s/gi, '');
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : undefined;
}

export const formatRm = (amount: number): string => `RM ${amount.toLocaleString('en-MY')}`;
