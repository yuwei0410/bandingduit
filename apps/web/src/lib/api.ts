import { askPatiently } from './ask-api';
import type { Card, Guide, Product } from './types';

const REVALIDATE_SECONDS = 300;

/**
 * Asks for public content and keeps the answer for five minutes. It throws on failure,
 * so a page that is already cached stays as it is instead of being replaced by an empty one.
 */
const request = <T>(
  tag: 'cards' | 'guides' | 'products',
  query: string,
  variables: { category?: string; slug?: string } = {},
): Promise<T> =>
  askPatiently<T>(query, variables, {
    next: {
      revalidate: REVALIDATE_SECONDS,
      // The second tag lets one hidden product or guide be removed at once.
      tags: variables.slug === undefined ? [tag] : [tag, `${tag}:${variables.slug}`],
    },
  });

export const CARD_FIELDS = `slug name bank { slug name } annualFeeRm cashbackPercent hasTravelPerks
  minAnnualIncomeRm interestRatePercent summary perks`;
export const GUIDE_FIELDS = 'slug title summary body';

export const fetchCards = async (): Promise<Card[]> =>
  (await request<{ cards: Card[] }>('cards', `{ cards { ${CARD_FIELDS} } }`)).cards;

const PRODUCT_FIELDS = `category slug provider name summary benefits details sourceName sourceUrl asOf`;

export const fetchProducts = async (category: string): Promise<Product[]> =>
  (
    await request<{ products: Product[] }>(
      'products',
      `query ($category: String!) { products(category: $category) { ${PRODUCT_FIELDS} } }`,
      { category },
    )
  ).products;

export const fetchProduct = async (category: string, slug: string): Promise<Product | null> =>
  (
    await request<{ product: Product | null }>(
      'products',
      `query ($category: String!, $slug: String!) {
        product(category: $category, slug: $slug) { ${PRODUCT_FIELDS} } }`,
      { category, slug },
    )
  ).product;

export const fetchGuides = async (): Promise<Guide[]> =>
  (await request<{ guides: Guide[] }>('guides', `{ guides { ${GUIDE_FIELDS} } }`)).guides;

export const fetchGuide = async (slug: string): Promise<Guide | null> =>
  (
    await request<{ guide: Guide | null }>(
      'guides',
      `query ($slug: String!) { guide(slug: $slug) { ${GUIDE_FIELDS} } }`,
      { slug },
    )
  ).guide;
