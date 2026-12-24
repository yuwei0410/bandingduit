import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideForm } from '@/components/GuideForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import { GUIDE_FIELDS } from '@/lib/api';
import type { Guide } from '@/lib/types';
import { saveGuide } from '../../actions';

export const metadata: Metadata = { title: 'Edit guide' };
export const maxDuration = 120;

interface Data {
  viewer: Viewer;
  adminGuide: { visible: boolean; guide: Guide } | null;
}

interface Props { params: Promise<{ slug: string }> }

export default async function EditGuidePage({ params }: Props) {
  const { slug } = await params;
  const { viewer, adminGuide } = await adminPageData<Data>(
    `query ($slug: String!) { viewer { role login }
      adminGuide(slug: $slug) { visible guide { ${GUIDE_FIELDS} } } }`,
    { slug },
  );
  if (!adminGuide) notFound();
  return (
    <section>
      <h1>{adminGuide.guide.title}</h1>
      <GuideForm
        save={saveGuide.bind(null, slug)}
        readOnly={viewer.role !== 'OWNER'}
        {...adminGuide}
      />
    </section>
  );
}
