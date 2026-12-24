import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CardForm } from '@/components/CardForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import { CARD_FIELDS } from '@/lib/api';
import type { Card } from '@/lib/types';
import { saveCard } from '../../actions';

export const metadata: Metadata = { title: 'Edit card' };
export const maxDuration = 120;

interface Data {
  viewer: Viewer;
  banks: Card['bank'][];
  adminCard: { visible: boolean; card: Card } | null;
}

interface Props { params: Promise<{ slug: string }> }

export default async function EditCardPage({ params }: Props) {
  const { slug } = await params;
  const { viewer, banks, adminCard } = await adminPageData<Data>(
    `query ($slug: String!) { viewer { role login } banks { slug name }
      adminCard(slug: $slug) { visible card { ${CARD_FIELDS} } } }`,
    { slug },
  );
  if (!adminCard) notFound();
  return (
    <section>
      <h1>{adminCard.card.name}</h1>
      <CardForm
        save={saveCard.bind(null, slug)}
        banks={banks}
        readOnly={viewer.role !== 'OWNER'}
        {...adminCard}
      />
    </section>
  );
}
