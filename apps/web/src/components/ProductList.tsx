'use client';

import { categoryBySlug, filterProducts, optionsOf, show } from '@bandingduit/catalogue';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import {
  type Choices, readChoices, saveChoices, savedChoices, subscribe,
} from '@/lib/choices';
import { MAX_COMPARE } from '@/lib/compare';
import type { Product } from '@/lib/types';

// The category comes as its address: its description holds functions, which a page cannot pass on.
export function ProductList({ category: slug, products }: { category: string; products: Product[] }) {
  const category = categoryBySlug(slug)!;
  const { one, many } = category;
  // The prebuilt page has no choices; the browser then adds the ones this tab remembers.
  const saved = useSyncExternalStore(subscribe, () => savedChoices(slug), () => '');
  const { chosen, picked } = readChoices(saved, category, products);
  const full = picked.length >= MAX_COMPARE;
  const set = (change: Partial<Choices>) => saveChoices(slug, { chosen, picked, ...change });
  const choose = (key: string, value: string | boolean) =>
    set({ chosen: { ...chosen, [key]: value } });
  const toggle = (product: string) =>
    set({
      picked: picked.includes(product)
        ? picked.filter((other) => other !== product)
        : [...picked, product],
    });

  const shown = filterProducts(category, products, chosen);
  const listed = category.details.filter(({ inList }) => inList);

  return (
    <>
      <form className="filters" onSubmit={(event) => event.preventDefault()}>
        {category.filters.map((filter) => {
          const { key, label, kind } = filter;
          if (kind === 'atMostTyped') {
            return (
              <label key={key}>
                {label}
                <input inputMode="numeric" value={String(chosen[key] ?? '')}
                  onChange={(e) => choose(key, e.target.value)} />
              </label>
            );
          }
          if (kind === 'oneOf') {
            return (
              <label key={key}>
                {label}
                <select value={String(chosen[key] ?? '')} onChange={(e) => choose(key, e.target.value)}>
                  <option value="">All</option>
                  {optionsOf(category, filter).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
            );
          }
          return (
            <label key={key} className="check">
              <input type="checkbox" checked={chosen[key] === true}
                onChange={(e) => choose(key, e.target.checked)} />
              {label}
            </label>
          );
        })}
        <button type="button" onClick={() => set({ chosen: {} })}>Reset filters</button>
      </form>

      <p aria-live="polite">
        {shown.length === 0
          ? `No ${many} match these filters.`
          : `Showing ${shown.length} of ${products.length} ${many}`}
      </p>

      <div className="grid">
        {shown.map((product) => (
          <article key={product.slug} className="card">
            <p className="provider">{product.provider}</p>
            <h2><Link href={`/${slug}/${product.slug}`}>{product.name}</Link></h2>
            <p>{product.summary}</p>
            <dl>
              {listed.map((detail) => (
                <div key={detail.key}>
                  <dt>{detail.label}</dt>
                  <dd>{show(detail, product.details)}</dd>
                </div>
              ))}
            </dl>
            <label className="check">
              <input type="checkbox" aria-label={`Compare ${product.name}`}
                checked={picked.includes(product.slug)}
                disabled={full && !picked.includes(product.slug)}
                onChange={() => toggle(product.slug)} />
              Compare
            </label>
          </article>
        ))}
      </div>

      {picked.length > 0 && (
        <section className="compare-bar" aria-label={`${category.name} to compare`}>
          <Link href={`/compare/${slug}?pick=${picked.join(',')}`} className="button">
            Compare {picked.length} {picked.length === 1 ? one : many}
          </Link>
          {products.filter((product) => picked.includes(product.slug)).map((product) => (
            <button key={product.slug} type="button" className="chip"
              aria-label={`Remove ${product.name}`} onClick={() => toggle(product.slug)}>
              {product.name} <span aria-hidden="true">×</span>
            </button>
          ))}
          {full && (
            <p role="status">
              You can compare up to {MAX_COMPARE} {many}. Remove one to choose another.
            </p>
          )}
        </section>
      )}
    </>
  );
}
