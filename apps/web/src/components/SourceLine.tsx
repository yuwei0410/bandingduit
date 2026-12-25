import { showDate } from '@bandingduit/catalogue';
import type { Product } from '@/lib/types';

/** Where the figures of a product come from, and when they were collected. */
export function SourceLine({ product }: { product: Product }) {
  return (
    <p className="source">
      Rates as of {showDate(product.asOf)}. Source:{' '}
      <a href={product.sourceUrl} target="_blank" rel="noopener noreferrer">{product.sourceName}</a>
    </p>
  );
}
