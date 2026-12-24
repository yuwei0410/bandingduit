import { and, asc, cosineDistance, eq, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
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
 * Makes the passages match the visible cards and guides. It asks the AI only about what changed,
 * and saves group by group, so that a failure halfway loses little.
 */
export async function refreshPassages(db: Db, ai: AiClient, signal: AbortSignal): Promise<void> {
  const docs = await listDocuments(db);
  const { kind, slug, hash } = passages;
  const stored = await db.selectDistinct({ kind, slug, hash }).from(passages);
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
}

/** The passages whose meaning is closest to the question's, closest first. */
export function nearestPassages(db: Db, vector: number[], count: number): Promise<Passage[]> {
  const { kind, slug, title, text, embedding } = passages;
  return db.select({ kind, slug, title, text }).from(passages)
    .orderBy(asc(cosineDistance(embedding, vector))).limit(count);
}
