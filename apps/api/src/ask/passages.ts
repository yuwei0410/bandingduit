import { and, asc, cosineDistance, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { withoutDetails } from '../db/errors';
import { passages } from '../db/schema';
import type { AiClient } from './client';
import { type Doc, listDocuments } from './documents';

const GROUP_SIZE = 5; // the most documents that the AI service takes at once
const INDEXING_LOCK = 2; // 1 is taken by callback requests

export interface Passage { kind: Doc['kind']; slug: string; title: string; text: string }

const named = ({ kind, slug }: Pick<Doc, 'kind' | 'slug'>) =>
  and(eq(passages.kind, kind), eq(passages.slug, slug));

/** Replaces the passages of these documents, all or none. */
async function saveGroup(db: Db, docs: Doc[], parts: Awaited<ReturnType<AiClient['passages']>>) {
  const rows = docs.flatMap(({ kind, slug, hash, title }, index) =>
    parts[index].map(({ text, vector }, position) =>
      ({ kind, slug, position, hash, title, text, embedding: vector })));
  await db.transaction(async (tx) => {
    // One at a time: two questions can find the same document missing.
    await tx.execute(sql`select pg_advisory_xact_lock(${INDEXING_LOCK})`);
    await tx.delete(passages).where(or(...docs.map(named)));
    if (rows.length) await tx.insert(passages).values(rows);
  });
}

/**
 * Makes the passages match what is visible. It asks the AI only about what changed, and saves
 * group by group, so that a failure halfway loses little. Returns what may be searched.
 */
export async function refreshPassages(
  db: Db,
  ai: AiClient,
  signal: AbortSignal,
  forProducts = false,
): Promise<Doc[]> {
  const docs = await listDocuments(db, forProducts);
  const { kind, slug, hash } = passages;
  const stored = await db.selectDistinct({ kind, slug, hash }).from(passages)
    // The other version of the website still needs the passages of the other kind.
    .where(inArray(kind, [forProducts ? 'product' : 'card', 'guide']));
  const key = (doc: Pick<Doc, 'kind' | 'slug' | 'hash'>) => `${doc.kind} ${doc.slug} ${doc.hash}`;

  const wanted = new Set(docs.map(key));
  const outdated = stored.filter((doc) => !wanted.has(key(doc)));
  if (outdated.length) {
    await db.delete(passages)
      .where(or(...outdated.map((doc) => and(named(doc), eq(hash, doc.hash)))));
  }

  const present = new Set(stored.map(key));
  const missing = docs.filter((doc) => !present.has(key(doc)));
  for (let start = 0; start < missing.length; start += GROUP_SIZE) {
    const group = missing.slice(start, start + GROUP_SIZE);
    await saveGroup(db, group, await ai.passages(group, signal));
  }
  return docs;
}

/**
 * The passages of these documents whose meaning is closest to the question's, closest first. Others
 * are ignored: an overlapping question can still save a card that was hidden a moment ago.
 */
export async function nearestPassages(
  db: Db,
  vector: number[],
  count: number,
  docs: Doc[],
): Promise<Passage[]> {
  const { kind, slug, title, text, embedding, hash } = passages;
  try {
    return await db.select({ kind, slug, title, text }).from(passages)
      .where(inArray(hash, docs.map((doc) => doc.hash)))
      .orderBy(asc(cosineDistance(embedding, vector))).limit(count);
  } catch (error) {
    throw withoutDetails(error, 'Searching the passages'); // the vector stands for the question
  }
}
