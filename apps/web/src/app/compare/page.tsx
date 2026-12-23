import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CompareTable } from '@/components/CompareTable';
import { fetchCards } from '@/lib/api';

export const revalidate = 300;
export const metadata: Metadata = { title: 'Compare cards' };

export default async function ComparePage() {
  const cards = await fetchCards();
  return (
    <>
      <h1>Compare cards</h1>
      <Suspense fallback={<p>Loading your selection…</p>}>
        <CompareTable cards={cards} />
      </Suspense>
    </>
  );
}
