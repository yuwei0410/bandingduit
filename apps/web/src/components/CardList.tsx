'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import {
  type Choices, NO_FILTERS, readChoices, saveChoices, savedChoices, subscribe,
} from '@/lib/choices';
import { MAX_COMPARE } from '@/lib/compare';
import { filterCards, formatRm, parseIncome } from '@/lib/filter';
import type { Card } from '@/lib/types';

export function CardList({ cards }: { cards: Card[] }) {
  // The prebuilt page has no choices; the browser then adds the ones this tab remembers.
  const saved = useSyncExternalStore(subscribe, savedChoices, () => '');
  const { picked, ...filters } = readChoices(saved, cards);
  const full = picked.length >= MAX_COMPARE;
  const set = (change: Partial<Choices>) => saveChoices({ ...filters, picked, ...change });
  const toggle = (slug: string) =>
    set({ picked: picked.includes(slug) ? picked.filter((s) => s !== slug) : [...picked, slug] });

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
        <button type="button" onClick={() => set(NO_FILTERS)}>Reset filters</button>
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
                checked={picked.includes(card.slug)}
                disabled={full && !picked.includes(card.slug)}
                onChange={() => toggle(card.slug)} />
              Compare
            </label>
          </article>
        ))}
      </div>

      {picked.length > 0 && (
        <section className="compare-bar" aria-label="Cards to compare">
          <Link href={`/compare?cards=${picked.join(',')}`} className="button">
            Compare {picked.length} {picked.length === 1 ? 'card' : 'cards'}
          </Link>
          {cards.filter((card) => picked.includes(card.slug)).map((card) => (
            <button key={card.slug} type="button" className="chip"
              aria-label={`Remove ${card.name}`} onClick={() => toggle(card.slug)}>
              {card.name} <span aria-hidden="true">×</span>
            </button>
          ))}
          {full && (
            <p role="status">
              You can compare up to {MAX_COMPARE} cards. Remove one to choose another.
            </p>
          )}
        </section>
      )}
    </>
  );
}
