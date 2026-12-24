import { count, eq, gt, lte, sql } from 'drizzle-orm';
import type { Problem } from '../admin/input';
import type { Db } from '../db/client';
import { askUses } from '../db/schema';

// Each question uses up some of Gemini's free daily limit.
const HOURLY_LIMIT = 10; // per visitor
const DAILY_LIMIT = 100; // for everyone together
const COUNTING_LOCK = 3; // callback requests use 1, passages 2
const DAY_AGO = sql`now() - interval '1 day'`;

/** Counts one question, unless a limit is reached. */
export function takeUse(db: Db, visitor: string): Promise<{ id: string } | { problem: Problem }> {
  const refuse = (message: string) => ({ problem: { field: '', message } });
  return db.transaction(async (tx) => {
    // One at a time, so that questions sent together cannot slip past the limits.
    await tx.execute(sql`select pg_advisory_xact_lock(${COUNTING_LOCK})`);
    const [{ today, thisHour }] = await tx.select({
      today: count(),
      thisHour: sql<number>`count(*) filter (where ${askUses.visitor} = ${visitor}
        and ${askUses.createdAt} > now() - interval '1 hour')`.mapWith(Number),
    }).from(askUses).where(gt(askUses.createdAt, DAY_AGO));
    if (thisHour >= HOURLY_LIMIT) {
      return refuse('You have asked several questions already. Please try again in an hour.');
    }
    if (today >= DAILY_LIMIT) {
      return refuse('The Ask box has answered enough questions for today. Please try again tomorrow.');
    }
    const [use] = await tx.insert(askUses).values({ visitor }).returning({ id: askUses.id });
    return use;
  });
}

/** For a question that never reached Gemini. */
export async function returnUse(db: Db, id: string): Promise<void> {
  await db.delete(askUses).where(eq(askUses.id, id));
}

export async function deleteOldUses(db: Db): Promise<void> {
  await db.delete(askUses).where(lte(askUses.createdAt, DAY_AGO));
}
