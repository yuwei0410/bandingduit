import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CardForm } from '@/components/CardForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import type { Card } from '@/lib/types';
import { saveCard } from '../actions';

export const metadata: Metadata = { title: 'Add card' };
export const maxDuration = 120;

export default async function NewCardPage() {
  const { viewer, banks } = await adminPageData<{ viewer: Viewer; banks: Card['bank'][] }>(
    '{ viewer { role login } banks { slug name } }',
  );
  if (viewer.role !== 'OWNER') redirect('/admin');
  return (
    <section>
      <h1>Add card</h1>
      <CardForm save={saveCard.bind(null, null)} banks={banks} />
    </section>
  );
}
