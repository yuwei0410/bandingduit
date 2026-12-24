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

interface Filter {
  slug?: string;
  /** Also return hidden rows. Only for people allowed into admin. */
  hiddenToo?: boolean;
}

export async function selectCards(
  db: Db,
  { slug, hiddenToo = false }: Filter = {},
): Promise<{ card: Card; visible: boolean }[]> {
  const rows = await db
    .select()
    .from(cards)
    .innerJoin(banks, eq(cards.bankId, banks.id))
    .where(
      and(
        hiddenToo ? undefined : eq(cards.visible, true),
        slug === undefined ? undefined : eq(cards.slug, slug),
      ),
    )
    .orderBy(asc(cards.name));

  return rows.map(({ cards: card, banks: bank }) => ({
    visible: card.visible,
    card: {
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
    },
  }));
}

export const listCards = async (db: Db): Promise<Card[]> =>
  (await selectCards(db)).map(({ card }) => card);

export const findCard = async (db: Db, slug: string): Promise<Card | null> =>
  (await selectCards(db, { slug }))[0]?.card ?? null;

export async function selectGuides(
  db: Db,
  { slug, hiddenToo = false }: Filter = {},
): Promise<{ guide: Guide; visible: boolean }[]> {
  const rows = await db
    .select()
    .from(guides)
    .where(
      and(
        hiddenToo ? undefined : eq(guides.visible, true),
        slug === undefined ? undefined : eq(guides.slug, slug),
      ),
    )
    .orderBy(asc(guides.title));

  return rows.map(({ slug, title, summary, body, visible }) => ({
    visible,
    guide: { slug, title, summary, body },
  }));
}

export const listGuides = async (db: Db): Promise<Guide[]> =>
  (await selectGuides(db)).map(({ guide }) => guide);

export const findGuide = async (db: Db, slug: string): Promise<Guide | null> =>
  (await selectGuides(db, { slug }))[0]?.guide ?? null;

export const listBanks = (db: Db): Promise<Card['bank'][]> =>
  db.select({ slug: banks.slug, name: banks.name }).from(banks).orderBy(asc(banks.name));
