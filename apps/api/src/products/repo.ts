import { type Category, categoryBySlug, type Details, readDetails } from '@bandingduit/catalogue';
import { and, eq, sql } from 'drizzle-orm';
import { problemsIn, slugify } from '../admin/input';
import { refused, saved, type SaveResult } from '../admin/repo';
import type { Db } from '../db/client';
import { products } from '../db/schema';
import { productInput } from './input';

export interface Product {
  category: string;
  slug: string;
  provider: string;
  name: string;
  summary: string;
  benefits: string[];
  details: Details;
  sourceName: string;
  sourceUrl: string;
  asOf: string;
}

const fields = {
  category: products.category,
  slug: products.slug,
  provider: products.provider,
  name: products.name,
  summary: products.summary,
  benefits: products.benefits,
  details: products.details,
  sourceName: products.sourceName,
  sourceUrl: products.sourceUrl,
  asOf: products.asOf,
};

interface Filter {
  category?: string;
  slug?: string;
  /** Also return hidden rows. Only for people allowed into admin. */
  hiddenToo?: boolean;
}

export async function selectProducts(
  db: Db,
  { category, slug, hiddenToo = false }: Filter = {},
): Promise<{ product: Product; visible: boolean }[]> {
  return db.select({ product: fields, visible: products.visible }).from(products)
    .where(and(
      hiddenToo ? undefined : eq(products.visible, true),
      category === undefined ? undefined : eq(products.category, category),
      slug === undefined ? undefined : eq(products.slug, slug),
    ))
    // "C" compares plain character codes, so every database gives the same order.
    .orderBy(sql`lower(${products.name}) collate "C"`);
}

export const listProducts = async (db: Db, category?: string): Promise<Product[]> =>
  (await selectProducts(db, { category })).map(({ product }) => product);

export const findProduct = async (db: Db, category: string, slug: string): Promise<Product | null> =>
  (await selectProducts(db, { category, slug }))[0]?.product ?? null;

/** Checks everything that the owner typed, so that all mistakes are explained at once. */
function read(category: Category, input: unknown) {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) {
    // The details have their own reasons, unless they are not even text.
    const typed = productInput.shape.details.safeParse((input as { details?: unknown }).details);
    const inDetails = typed.success ? readDetails(category, typed.data).problems : [];
    return { problems: [...problemsIn(parsed.error), ...inDetails] };
  }
  const { details, problems } = readDetails(category, parsed.data.details);
  return problems.length ? { problems } : { row: { ...parsed.data, details } };
}

export async function addProduct(db: Db, category: Category, input: unknown): Promise<SaveResult> {
  const { row, problems } = read(category, input);
  if (!row) return refused(...problems);
  // The database decides who was first, so two saves at the same moment cannot both win.
  const [added] = await db.insert(products)
    .values({ ...row, category: category.slug, slug: slugify(row.name) })
    .onConflictDoNothing({ target: products.slug }).returning({ slug: products.slug });
  return added
    ? saved(added.slug)
    : refused({ field: 'name', message: 'A product with this name already exists.' });
}

/** Changes a product. Its slug and category never change, so links keep working. */
export async function changeProduct(db: Db, slug: string, input: unknown): Promise<SaveResult> {
  const [existing] = await selectProducts(db, { slug, hiddenToo: true });
  const category = existing && categoryBySlug(existing.product.category);
  if (!category) return refused({ field: '', message: 'This product no longer exists.' });
  const { row, problems } = read(category, input);
  if (!row) return refused(...problems);
  await db.update(products).set(row).where(eq(products.slug, slug));
  return saved(slug);
}
