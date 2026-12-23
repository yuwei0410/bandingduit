import type { Metadata } from 'next';
import { CardList } from '@/components/CardList';
import { fetchCards } from '@/lib/api';

export const revalidate = 300;
export const metadata: Metadata = { title: 'Credit cards' };

export default async function CardsPage() {
  return (
    <>
      <h1>Credit cards</h1>
      <CardList cards={await fetchCards()} />
    </>
  );
}
