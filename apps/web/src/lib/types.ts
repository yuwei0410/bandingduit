import type { Details } from '@bandingduit/catalogue';

/** A product of any category, as the API answers it. */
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

export interface Guide {
  slug: string;
  title: string;
  summary: string;
  body: string;
}
