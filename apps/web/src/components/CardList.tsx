'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MAX_COMPARE } from '@/lib/compare';
import { filterCards, formatRm, parseIncome } from '@/lib/filter';
import type { Card } from '@/lib/types';

const NO_FILTERS = { maxFee: '', income: '', cashbackOnly: false, travelOnly: false };

export function CardList({ cards }: { cards: Card[] }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (slug: string) =>
    setSelected((old) => (old.includes(slug) ? old.filter((s) => s !== slug) : [...old, slug]));
  const set = (change: Partial<typeof NO_FILTERS>) => setFilters((old) => ({ ...old, ...change }));

  const shown = filterCards(cards, {
    maxAnnualFeeRm: parseIncome(filters.maxFee),
    annualIncomeRm: parseIncome(filters.income),
    cashbackOnly: filters.cashbackOnly,
    travelOnly: filters.travelOnly,
  });

  return (
    <>
      <form className="filters" onSubmit={(event) => event.preventDefault()}>
        <label>
          Max annual fee (RM)
          <input inputMode="numeric" value={filters.maxFee}
            onChange={(e) => set({ maxFee: e.target.value })} />
        </label>
        <label>
          Your yearly income (RM)
          <input inputMode="numeric" value={filters.income}
            onChange={(e) => set({ income: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={filters.cashbackOnly}
            onChange={(e) => set({ cashbackOnly: e.target.checked })} />
          Cashback only
        </label>
        <label className="check">
          <input type="checkbox" checked={filters.travelOnly}
            onChange={(e) => set({ travelOnly: e.target.checked })} />
          Travel perks
        </label>
        <button type="button" onClick={() => setFilters(NO_FILTERS)}>Reset filters</button>
      </form>

      <p aria-live="polite">
        {shown.length === 0
          ? 'No cards match these filters.'
          : `Showing ${shown.length} of ${cards.length} cards`}
      </p>

      <div className="grid">
        {shown.map((card) => (
          <article key={card.slug} className="card">
            <p className="bank">{card.bank.name}</p>
            <h2><Link href={`/cards/${card.slug}`}>{card.name}</Link></h2>
            <p>{card.summary}</p>
            <dl>
              <dt>Annual fee</dt>
              <dd>{card.annualFeeRm === 0 ? 'No fee' : formatRm(card.annualFeeRm)}</dd>
              <dt>Cashback</dt>
              <dd>{card.cashbackPercent === 0 ? 'None' : `Up to ${card.cashbackPercent}%`}</dd>
              <dt>Minimum yearly income</dt>
              <dd>{formatRm(card.minAnnualIncomeRm)}</dd>
              <dt>Interest a year</dt>
              <dd>{card.interestRatePercent}%</dd>
            </dl>
            <label className="check">
              <input type="checkbox" aria-label={`Compare ${card.name}`}
                checked={selected.includes(card.slug)}
                disabled={!selected.includes(card.slug) && selected.length >= MAX_COMPARE}
                onChange={() => toggle(card.slug)} />
              Compare
            </label>
          </article>
        ))}
      </div>

      {selected.length > 0 && (
        <p className="compare-bar">
          <Link href={`/compare?cards=${selected.join(',')}`} className="button">
            Compare {selected.length} {selected.length === 1 ? 'card' : 'cards'}
          </Link>
        </p>
      )}
    </>
  );
}
