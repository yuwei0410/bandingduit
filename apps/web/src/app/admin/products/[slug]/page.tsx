import { categoryBySlug } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ProductForm } from '@/components/ProductForm';
import { adminPageData, type Viewer } from '@/lib/admin-api';
import { PRODUCT_FIELDS } from '@/lib/api';
import type { Product } from '@/lib/types';
import { saveProduct } from '../../actions';

export const maxDuration = 120;

interface Data {
  viewer: Viewer;
  adminProduct: { visible: boolean; product: Product } | null;
}

interface Props { params: Promise<{ slug: string }> }

/** Asked once for the title and the page together. */
const read = cache((slug: string) => adminPageData<Data>(
  `query ($slug: String!) { viewer { role login }
    adminProduct(slug: $slug) { visible product { ${PRODUCT_FIELDS} } } }`,
  { slug },
));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { adminProduct } = await read((await params).slug);
  return adminProduct ? { title: adminProduct.product.name } : {};
}

export default async function EditProductPage({ params }: Props) {
  const { slug } = await params;
  const { viewer, adminProduct } = await read(slug);
  const category = adminProduct && categoryBySlug(adminProduct.product.category);
  if (!adminProduct || !category) notFound();
  return (
    <section>
      <h1>{adminProduct.product.name}</h1>
      <ProductForm
        save={saveProduct.bind(null, category.slug, slug)}
        category={category.slug}
        readOnly={viewer.role !== 'OWNER'}
        {...adminProduct}
      />
    </section>
  );
}
