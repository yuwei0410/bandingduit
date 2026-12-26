import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { guides } from '../db/schema';
import { guideInput, type Problem, problemsIn, slugify } from './input';

export interface SaveResult { slug: string | null; problems: Problem[] }

export const saved = (slug: string): SaveResult => ({ slug, problems: [] });
export const refused = (...problems: Problem[]): SaveResult => ({ slug: null, problems });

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
