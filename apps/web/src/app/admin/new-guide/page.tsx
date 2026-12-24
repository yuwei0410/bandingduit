import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GuideForm } from '@/components/GuideForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import { saveGuide } from '../actions';

export const metadata: Metadata = { title: 'Add guide' };
export const maxDuration = 120;

export default async function NewGuidePage() {
  const { viewer } = await adminPageData<{ viewer: Viewer }>('{ viewer { role login } }');
  if (viewer.role !== 'OWNER') redirect('/admin');
  return (
    <section>
      <h1>Add guide</h1>
      <GuideForm save={saveGuide.bind(null, null)} />
    </section>
  );
}
