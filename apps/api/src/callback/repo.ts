import { and, asc, count, desc, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type Problem, problemsIn } from '../admin/input';
import type { Db } from '../db/client';
import { withoutDetails } from '../db/errors';
import { callbackRequests, cards, contactReveals, products } from '../db/schema';
import { callbackInput } from './input';
import { formatPhone } from './mask';

const HOURLY_LIMIT = 5; // per visitor
const DAILY_LIMIT = 50; // for everyone together
const LONGEST_LIST = 100;
const SAVING_LOCK = 1; // any fixed number that nothing else in this database uses

/** Requests older than this are deleted, and are not shown while they wait for that. */
export const EXPIRY = sql`now() - interval '30 days'`;

/**
 * What a request is about. A card comes first: only the first version of the website sends one, and
 * the API of that time changes the card of a request without its product.
 */
export const productName = sql<string>`coalesce(${cards.name}, ${products.name})`;

export interface CallbackResult { saved: boolean; problems: Problem[] }

const SAVED: CallbackResult = { saved: true, problems: [] };
const refused = (...problems: Problem[]): CallbackResult => ({ saved: false, problems });

interface Choice { productId: number | null; cardId: number | null }

/** Finds what the visitor chose, or says why it cannot be chosen. */
async function findChoice(
  db: Db,
  { productSlug, cardSlug }: { productSlug?: string | null; cardSlug?: string | null },
): Promise<Choice | Problem> {
  const isOld = typeof productSlug !== 'string' && typeof cardSlug === 'string';
  const word = isOld ? 'card' : 'product';
  const slug = (isOld ? cardSlug : productSlug) ?? '';
  const [product] = await db.select({ id: products.id, visible: products.visible }).from(products)
    .where(eq(products.slug, slug));
  if (isOld) {
    const [card] = await db.select({ id: cards.id }).from(cards)
      .where(and(eq(cards.slug, slug), eq(cards.visible, true)));
    // The same card as a product may well be hidden: only the first website still offers it.
    if (card) return { productId: product?.id ?? null, cardId: card.id };
  } else if (product?.visible) {
    return { productId: product.id, cardId: null };
  }
  return {
    field: `${word}Slug`,
    message: slug
      ? `This ${word} is no longer offered. Please choose another.` // hidden while the form was open
      : `Choose a ${word} from the list.`,
  };
}

/** Saves what a visitor sent. The same form ID again corrects the request instead of adding one. */
export async function saveRequest(
  db: Db,
  visitor: string,
  input: unknown,
): Promise<CallbackResult> {
  const parsed = callbackInput.safeParse(input);
  const problems = parsed.success ? [] : problemsIn(parsed.error);
  if (problems.some(({ field }) => field === 'id' || field === 'attempt')) {
    return refused({ field: '', message: 'Please reload the page and try again.' });
  }
  const choice = await findChoice(db, input as { productSlug?: string; cardSlug?: string });
  if ('field' in choice) problems.push(choice);
  if (!parsed.success || 'field' in choice) return refused(...problems);

  const { id, attempt, name, phone, email } = parsed.data;
  const details = { attempt, name, phone, email, ...choice };
  try {
    return await db.transaction(async (tx) => {
      // One at a time, so that requests sent together cannot slip past the limits.
      await tx.execute(sql`select pg_advisory_xact_lock(${SAVING_LOCK})`);
      const [earlier] = await tx.select({ attempt: callbackRequests.attempt })
        .from(callbackRequests).where(eq(callbackRequests.id, id));
      if (earlier) {
        // An older copy can arrive late, after waiting for this API to wake up.
        if (attempt >= earlier.attempt) {
          await tx.update(callbackRequests).set(details).where(eq(callbackRequests.id, id));
        }
        return SAVED;
      }

      const [{ today, thisHour }] = await tx.select({
        today: count(),
        thisHour: sql<number>`count(*) filter (where ${callbackRequests.visitor} = ${visitor}
          and ${callbackRequests.createdAt} > now() - interval '1 hour')`.mapWith(Number),
      }).from(callbackRequests)
        .where(gt(callbackRequests.createdAt, sql`now() - interval '1 day'`));
      if (thisHour >= HOURLY_LIMIT) {
        return refused({
          field: '',
          message: 'You have sent several requests already. Please try again in an hour.',
        });
      }
      if (today >= DAILY_LIMIT) {
        return refused({
          field: '',
          message: 'This demo has received enough requests for today. Please try again tomorrow.',
        });
      }
      await tx.insert(callbackRequests).values({ id, ...details, visitor });
      return SAVED;
    });
  } catch (error) {
    throw withoutDetails(error, 'Saving a callback request');
  }
}

/** A request as it is stored, with nothing masked. Never send this to a browser as it is. */
export interface StoredRequest {
  id: string;
  name: string;
  phone: string;
  email: string;
  productName: string;
  createdAt: Date;
  announcedAt: Date | null;
  reveals: { login: string; revealedAt: Date }[];
}

/** The newest requests and who looked at their details. */
export async function listRequests(db: Db): Promise<StoredRequest[]> {
  const { id, name, phone, email, createdAt, announcedAt } = callbackRequests;
  const requests = await db
    .select({ id, name, phone, email, createdAt, announcedAt, productName })
    .from(callbackRequests)
    .leftJoin(products, eq(callbackRequests.productId, products.id))
    .leftJoin(cards, eq(callbackRequests.cardId, cards.id))
    .where(gt(createdAt, EXPIRY))
    .orderBy(desc(createdAt))
    .limit(LONGEST_LIST);
  const reveals = await db.select().from(contactReveals)
    .where(inArray(contactReveals.requestId, requests.map((request) => request.id)))
    .orderBy(asc(contactReveals.revealedAt));
  return requests.map((request) => ({
    ...request,
    reveals: reveals.filter(({ requestId }) => requestId === request.id),
  }));
}

/** Gives the full details to the owner. Without a record of it, nothing is given. */
export async function revealContact(
  db: Db,
  id: string,
  login: string,
): Promise<{ phone: string; email: string } | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return db.transaction(async (tx) => {
    const { phone, email, createdAt } = callbackRequests;
    const [contact] = await tx.select({ phone, email }).from(callbackRequests)
      .where(and(eq(callbackRequests.id, id), gt(createdAt, EXPIRY)));
    if (!contact) return null;
    await tx.insert(contactReveals).values({ requestId: id, login });
    return { phone: formatPhone(contact.phone), email: contact.email };
  });
}

export async function deleteOldRequests(db: Db): Promise<void> {
  await db.delete(callbackRequests).where(lte(callbackRequests.createdAt, EXPIRY));
}
