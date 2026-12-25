import { categoryBySlug } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ProductForm } from '@/components/ProductForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import { saveProduct } from '../../actions';

export const maxDuration = 120;

interface Props { params: Promise<{ category: string }> }

/** Today in Malaysia, such as 2026-12-25, whatever the server's time zone. */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = categoryBySlug((await params).category);
  return category ? { title: `Add ${category.one}` } : {};
}

export default async function NewProductPage({ params }: Props) {
  const category = categoryBySlug((await params).category);
  if (!category) notFound();
  const { viewer } = await adminPageData<{ viewer: Viewer }>('{ viewer { role login } }');
  if (viewer.role !== 'OWNER') redirect('/admin');
  return (
    <section>
      <h1>Add {category.one}</h1>
      <ProductForm
        save={saveProduct.bind(null, category.slug, null)}
        category={category.slug}
        today={today()}
      />
    </section>
  );
}
