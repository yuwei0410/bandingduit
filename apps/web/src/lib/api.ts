import type { Card, Guide } from './types';

const REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 90_000; // free hosting can take a minute to wake up
// Render can answer 502 for up to half a minute while it wakes the API.
const RETRY_PAUSES_MS = [2_000, 4_000, 8_000, 12_000, 16_000];
const ATTEMPTS = RETRY_PAUSES_MS.length + 1;

export class ApiError extends Error {
  override name = 'ApiError';
}

/**
 * Asks the API. It always throws on failure and never returns partial data,
 * so a page that is already cached stays as it is instead of being replaced by an empty one.
 */
async function request<T>(
  tag: 'cards' | 'guides',
  query: string,
  variables: Record<string, string> = {},
): Promise<T> {
  const url = process.env.API_URL;
  if (!url) throw new ApiError('API_URL is not set');

  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSES_MS[attempt - 2]));
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        next: { revalidate: REVALIDATE_SECONDS, tags: [tag] },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new ApiError(`API answered ${response.status}`);
      const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
      if (body.errors?.length || !body.data) {
        throw new ApiError(body.errors?.[0]?.message ?? 'API sent no data');
      }
      return body.data;
    } catch (error) {
      lastError = error;
    }
  }
  throw new ApiError(`Could not reach the API after ${ATTEMPTS} attempts`, { cause: lastError });
}

const CARD_FIELDS = `slug name bank { slug name } annualFeeRm cashbackPercent hasTravelPerks
  minAnnualIncomeRm interestRatePercent summary perks`;
const GUIDE_FIELDS = 'slug title summary body';

export const fetchCards = async (): Promise<Card[]> =>
  (await request<{ cards: Card[] }>('cards', `{ cards { ${CARD_FIELDS} } }`)).cards;

export const fetchCard = async (slug: string): Promise<Card | null> =>
  (
    await request<{ card: Card | null }>(
      'cards',
      `query ($slug: String!) { card(slug: $slug) { ${CARD_FIELDS} } }`,
      { slug },
    )
  ).card;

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
