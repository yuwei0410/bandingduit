import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatRm } from '@/lib/filter';
import { fetchCard, fetchCards } from '@/lib/api';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await fetchCards()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = await fetchCard((await params).slug);
  return card ? { title: card.name, description: card.summary } : {};
}

export default async function CardPage({ params }: Props) {
  const card = await fetchCard((await params).slug);
  if (!card) notFound();

  return (
    <article className="prose">
      <p className="bank">{card.bank.name}</p>
      <h1>{card.name}</h1>
      <p>{card.summary}</p>
      <h2>Benefits</h2>
      <ul>
        {card.perks.map((perk) => <li key={perk}>{perk}</li>)}
      </ul>
      <h2>Costs and requirements</h2>
      <dl>
        <dt>Annual fee</dt>
        <dd>{card.annualFeeRm === 0 ? 'No fee' : formatRm(card.annualFeeRm)}</dd>
        <dt>Interest a year</dt>
        <dd>{card.interestRatePercent}%</dd>
        <dt>Minimum yearly income</dt>
        <dd>{formatRm(card.minAnnualIncomeRm)}</dd>
      </dl>
      <p>
        <Link href={`/request-callback?card=${card.slug}`}>
          Request a callback about this card (demo)
        </Link>
      </p>
      <p><Link href="/cards">Back to all cards</Link></p>
    </article>
  );
}
