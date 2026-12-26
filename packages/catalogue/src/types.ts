/** Money is in sen (100 = RM 1) and rates in basis points (100 = 1%). null means "not known". */
export type Value = number | boolean | string | null;
export type Details = Record<string, Value>;

/** One thing that products of a category are compared on. */
export interface Detail {
  key: string;
  label: string;
  kind: 'money' | 'rate' | 'months' | 'yesNo' | 'text' | 'choice';
  /** What a choice may be. */
  options?: string[];
  hint?: string;
  /** What 0 means, such as "No fee". */
  zero?: string;
  /** The figure is the highest possible, so it is shown as "Up to". */
  upTo?: true;
  /** Without this the detail always applies. */
  applies?: (details: Details) => boolean;
  /** Shown on the list too, not only on the product page and in the comparison. */
  inList: boolean;
}

export interface Filter {
  key: string;
  label: string;
  detail: string;
  /** For `within`: the detail that holds the highest, where `detail` holds the lowest. */
  detailTo?: string;
  /**
   * Up to the amount that the visitor types, more than nothing, yes, the option that they chose, or
   * from `detail` to `detailTo` with the typed number between them. For months, they type years.
   */
  kind: 'atMostTyped' | 'aboveZero' | 'yes' | 'oneOf' | 'within';
}

export interface Category {
  /** Also the web address of the list. */
  slug: string;
  name: string;
  one: string;
  many: string;
  details: Detail[];
  filters: Filter[];
  /** The detail by which the AI gets the products in order. It then compares with fewer mistakes. */
  orderForAi: string;
}
