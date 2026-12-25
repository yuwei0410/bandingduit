import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { banks, cards, guides } from '../db/schema';
import { cardInput, guideInput, type Problem, problemsIn, slugify } from './input';

export interface SaveResult { slug: string | null; problems: Problem[] }

export const saved = (slug: string): SaveResult => ({ slug, problems: [] });
export const refused = (...problems: Problem[]): SaveResult => ({ slug: null, problems });

/** Adds a card, or changes the one with this slug. The slug never changes, so links keep working. */
export async function saveCard(db: Db, slug: string | null, input: unknown): Promise<SaveResult> {
  const parsed = cardInput.safeParse(input);
  const bankSlug = (input as { bankSlug: string }).bankSlug;
  const [bank] = await db.select().from(banks).where(eq(banks.slug, bankSlug));
  const problems = parsed.success ? [] : problemsIn(parsed.error);
  if (!bank) problems.push({ field: 'bankSlug', message: 'Choose a bank from the list.' });
  if (!parsed.success || !bank) return refused(...problems);

  const card = parsed.data;
  const row = {
    ...card,
    bankId: bank.id,
    cashbackBps: Math.round(card.cashbackPercent * 100),
    interestRateBps: Math.round(card.interestRatePercent * 100),
  };
  if (slug !== null) {
    const changed = await db.update(cards).set(row).where(eq(cards.slug, slug))
      .returning({ slug: cards.slug });
    return changed.length
      ? saved(slug)
      : refused({ field: '', message: 'This card no longer exists.' });
  }
  // The database decides who was first, so two saves at the same moment cannot both win.
  const [added] = await db.insert(cards).values({ ...row, slug: slugify(row.name) })
    .onConflictDoNothing({ target: cards.slug }).returning({ slug: cards.slug });
  return added
    ? saved(added.slug)
    : refused({ field: 'name', message: 'A card with this name already exists.' });
}

/** Adds a guide, or changes the one with this slug. */
export async function saveGuide(db: Db, slug: string | null, input: unknown): Promise<SaveResult> {
  const parsed = guideInput.safeParse(input);
  if (!parsed.success) return refused(...problemsIn(parsed.error));
  const row = parsed.data;
  if (slug !== null) {
    const changed = await db.update(guides).set(row).where(eq(guides.slug, slug))
      .returning({ slug: guides.slug });
    return changed.length
      ? saved(slug)
      : refused({ field: '', message: 'This guide no longer exists.' });
  }
  const [added] = await db.insert(guides).values({ ...row, slug: slugify(row.title) })
    .onConflictDoNothing({ target: guides.slug }).returning({ slug: guides.slug });
  return added
    ? saved(added.slug)
    : refused({ field: 'title', message: 'A guide with this title already exists.' });
}
