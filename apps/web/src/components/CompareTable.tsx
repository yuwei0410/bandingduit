'use client';

import { categoryBySlug } from '@bandingduit/catalogue';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { compareRows, MAX_COMPARE, parseCompare } from '@/lib/compare';
import type { Product } from '@/lib/types';
import { SourceLine } from './SourceLine';

export function CompareTable({ category: slug, products }: { category: string; products: Product[] }) {
  const category = categoryBySlug(slug)!;
  const chosen = parseCompare(useSearchParams().get('pick'), products);

  if (chosen.length === 0) {
    return (
      <p>
        No {category.many} selected.{' '}
        <Link href={`/${slug}`}>Choose up to {MAX_COMPARE} {category.many} to compare.</Link>
      </p>
    );
  }

  return (
    <div className="table-scroll">
      <table className="comparison">
        <thead>
          <tr>
            <td />
            {chosen.map((product) => (
              <th key={product.slug} scope="col">
                <Link href={`/${slug}/${product.slug}`}>{product.name}</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {compareRows(category, chosen).map(({ label, cells }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {cells.map((cell, index) => <td key={chosen[index].slug}>{cell}</td>)}
            </tr>
          ))}
          <tr>
            <th scope="row">Source</th>
            {chosen.map((product) => (
              <td key={product.slug}><SourceLine product={product} /></td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
