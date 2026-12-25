import type { Db } from './client';
import { banks, cards, guides, products } from './schema';
import { seedBanks, seedCards, seedGuides } from './seed-data';
import { seedProducts } from './seed-products';

/** Adds missing content. Existing rows are never changed, so later edits survive. */
export async function seed(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(banks).values(seedBanks).onConflictDoNothing({ target: banks.slug });
    const bankIds = new Map((await tx.select().from(banks)).map((b) => [b.slug, b.id]));
    await tx
      .insert(cards)
      .values(
        seedCards.map(({ bank, cashbackPercent, interestRatePercent, ...card }) => ({
          ...card,
          bankId: bankIds.get(bank)!,
          cashbackBps: Math.round(cashbackPercent * 100),
          interestRateBps: Math.round(interestRatePercent * 100),
        })),
      )
      .onConflictDoNothing({ target: cards.slug });
    await tx.insert(products).values(seedProducts).onConflictDoNothing({ target: products.slug });
    await tx.insert(guides).values(seedGuides).onConflictDoNothing({ target: guides.slug });
  });
}
