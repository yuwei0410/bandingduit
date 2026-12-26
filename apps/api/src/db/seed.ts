import type { Db } from './client';
import { guides, products } from './schema';
import { seedGuides } from './seed-data';
import { seedProducts } from './seed-products';

/** Adds missing content. Existing rows are never changed, so later edits survive. */
export async function seed(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(products).values(seedProducts).onConflictDoNothing({ target: products.slug });
    await tx.insert(guides).values(seedGuides).onConflictDoNothing({ target: guides.slug });
  });
}
