import { createHash } from 'node:crypto';
import type { Db } from '../db/client';
import { type Card, listCards, listGuides } from '../repo';

/** Raise this when the AI service changes its embedding model or how it cuts text. */
const INDEX_VERSION = 1;

/** A card or guide as text for the AI. */
export interface Doc {
  kind: 'card' | 'guide';
  slug: string;
  title: string;
  text: string;
  /** Changes whenever the document must be indexed again. */
  hash: string;
}

const ringgit = (amount: number) => `RM ${amount.toLocaleString('en-MY')}`;
const yesNo = (value: boolean) => (value ? 'yes' : 'no');

function doc(kind: Doc['kind'], slug: string, title: string, text: string): Doc {
  const hash = createHash('sha256').update(JSON.stringify([INDEX_VERSION, title, text])).digest('hex');
  return { kind, slug, title, text, hash };
}

const cardText = (card: Card) => [
  `${card.name} is a credit card from ${card.bank.name}. ${card.summary}`,
  `Benefits: ${card.perks.join('; ')}.`,
  `Annual fee: ${ringgit(card.annualFeeRm)}. Cashback: ${card.cashbackPercent}%. `
    + `Travel perks: ${yesNo(card.hasTravelPerks)}. `
    + `Minimum yearly income: ${ringgit(card.minAnnualIncomeRm)}. `
    + `Interest rate: ${card.interestRatePercent}% a year.`,
].join('\n');

/** Everything the Ask box may answer from. Hidden cards and guides are left out. */
export async function listDocuments(db: Db): Promise<Doc[]> {
  const [cards, guides] = await Promise.all([listCards(db), listGuides(db)]);
  return [
    ...cards.map((card) => doc('card', card.slug, card.name, cardText(card))),
    ...guides.map(({ slug, title, summary, body }) =>
      doc('guide', slug, title, `${summary}\n\n${body}`)),
  ];
}

/**
 * All cards at a glance. A search finds only the closest few passages, so "Which card has the
 * highest cashback?" and "Which cards have lounge visits?" need this to be answered correctly.
 * In order of income, because the AI then compares amounts with fewer mistakes.
 */
export const cardTable = (cards: Card[]): string => cards
  .toSorted((a, b) => a.minAnnualIncomeRm - b.minAnnualIncomeRm).map((card) =>
  `${card.name}: ${card.bank.name}, annual fee ${ringgit(card.annualFeeRm)}, `
  + `cashback ${card.cashbackPercent}%, travel perks ${yesNo(card.hasTravelPerks)}, `
  + `minimum yearly income ${ringgit(card.minAnnualIncomeRm)}, `
  + `interest rate ${card.interestRatePercent}% a year, benefits: ${card.perks.join('; ')}`).join('\n');
