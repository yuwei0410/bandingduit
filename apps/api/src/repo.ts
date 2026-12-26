import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './db/client';
import { guides } from './db/schema';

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
