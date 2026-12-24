import { askPatiently } from './ask-api';
import type { Card, Guide } from './types';

const REVALIDATE_SECONDS = 300;

/**
 * Asks for public content and keeps the answer for five minutes. It throws on failure,
 * so a page that is already cached stays as it is instead of being replaced by an empty one.
 */
const request = <T>(
  tag: 'cards' | 'guides',
  query: string,
  slug?: string,
): Promise<T> =>
  askPatiently<T>(query, slug === undefined ? {} : { slug }, {
    next: {
      revalidate: REVALIDATE_SECONDS,
      // The second tag lets one hidden card or guide be removed at once.
      tags: slug === undefined ? [tag] : [tag, `${tag}:${slug}`],
    },
  });

export const CARD_FIELDS = `slug name bank { slug name } annualFeeRm cashbackPercent hasTravelPerks
  minAnnualIncomeRm interestRatePercent summary perks`;
export const GUIDE_FIELDS = 'slug title summary body';

export const fetchCards = async (): Promise<Card[]> =>
  (await request<{ cards: Card[] }>('cards', `{ cards { ${CARD_FIELDS} } }`)).cards;

export const fetchCard = async (slug: string): Promise<Card | null> =>
  (
    await request<{ card: Card | null }>(
      'cards',
      `query ($slug: String!) { card(slug: $slug) { ${CARD_FIELDS} } }`,
      slug,
    )
  ).card;

export const fetchGuides = async (): Promise<Guide[]> =>
  (await request<{ guides: Guide[] }>('guides', `{ guides { ${GUIDE_FIELDS} } }`)).guides;

export const fetchGuide = async (slug: string): Promise<Guide | null> =>
  (
    await request<{ guide: Guide | null }>(
      'guides',
      `query ($slug: String!) { guide(slug: $slug) { ${GUIDE_FIELDS} } }`,
      slug,
    )
  ).guide;
