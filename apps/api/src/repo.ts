import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './db/client';
import { banks, cards, guides } from './db/schema';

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

async function selectCards(db: Db, slug?: string): Promise<Card[]> {
  const rows = await db
    .select()
    .from(cards)
    .innerJoin(banks, eq(cards.bankId, banks.id))
    .where(and(eq(cards.visible, true), slug === undefined ? undefined : eq(cards.slug, slug)))
    .orderBy(asc(cards.name));

  return rows.map(({ cards: card, banks: bank }) => ({
    slug: card.slug,
    name: card.name,
    bank: { slug: bank.slug, name: bank.name },
    annualFeeRm: card.annualFeeRm,
    cashbackPercent: card.cashbackBps / 100,
    hasTravelPerks: card.hasTravelPerks,
    minAnnualIncomeRm: card.minAnnualIncomeRm,
    interestRatePercent: card.interestRateBps / 100,
    summary: card.summary,
    perks: card.perks,
  }));
}

export const listCards = (db: Db): Promise<Card[]> => selectCards(db);

export const findCard = async (db: Db, slug: string): Promise<Card | null> =>
  (await selectCards(db, slug))[0] ?? null;

const guideColumns = {
  slug: guides.slug,
  title: guides.title,
  summary: guides.summary,
  body: guides.body,
};

export const listGuides = (db: Db): Promise<Guide[]> =>
  db.select(guideColumns).from(guides).where(eq(guides.visible, true)).orderBy(asc(guides.title));

export async function findGuide(db: Db, slug: string): Promise<Guide | null> {
  const rows = await db
    .select(guideColumns)
    .from(guides)
    .where(and(eq(guides.visible, true), eq(guides.slug, slug)));
  return rows[0] ?? null;
}
