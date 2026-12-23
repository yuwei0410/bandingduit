'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { parseCompare } from '@/lib/compare';
import { formatRm } from '@/lib/filter';
import type { Card } from '@/lib/types';

const ROWS: [string, (card: Card) => string][] = [
  ['Bank', (c) => c.bank.name],
  ['Annual fee', (c) => (c.annualFeeRm === 0 ? 'No fee' : formatRm(c.annualFeeRm))],
  ['Cashback', (c) => (c.cashbackPercent === 0 ? 'None' : `Up to ${c.cashbackPercent}%`)],
  ['Travel perks', (c) => (c.hasTravelPerks ? 'Yes' : 'No')],
  ['Minimum yearly income', (c) => formatRm(c.minAnnualIncomeRm)],
  ['Interest a year', (c) => `${c.interestRatePercent}%`],
  ['Benefits', (c) => c.perks.join(', ')],
];

export function CompareTable({ cards }: { cards: Card[] }) {
  const chosen = parseCompare(useSearchParams().get('cards'), cards);

  if (chosen.length === 0) {
    return (
      <p>
        No cards selected. <Link href="/cards">Choose up to 3 cards to compare.</Link>
      </p>
    );
  }

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <td />
            {chosen.map((card) => (
              <th key={card.slug} scope="col">
                <Link href={`/cards/${card.slug}`}>{card.name}</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {chosen.map((card) => <td key={card.slug}>{value(card)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
