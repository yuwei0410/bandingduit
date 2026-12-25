import type { Details } from '@bandingduit/catalogue';
import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { products } from '../db/schema';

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
    .orderBy(asc(products.name));
}

export const listProducts = async (db: Db, category?: string): Promise<Product[]> =>
  (await selectProducts(db, { category })).map(({ product }) => product);

export const findProduct = async (db: Db, category: string, slug: string): Promise<Product | null> =>
  (await selectProducts(db, { category, slug }))[0]?.product ?? null;
