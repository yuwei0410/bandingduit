import { CATEGORIES, categoryBySlug } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductList } from '@/components/ProductList';
import { fetchProducts } from '@/lib/api';

export const revalidate = 300;
export const dynamicParams = false; // only the categories that exist

type Props = { params: Promise<{ category: string }> };

export const generateStaticParams = () => CATEGORIES.map(({ slug }) => ({ category: slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: categoryBySlug((await params).category)?.name };
}

export default async function CategoryPage({ params }: Props) {
  const category = categoryBySlug((await params).category);
  if (!category) notFound();

  return (
    <>
      <h1>{category.name}</h1>
      <ProductList category={category.slug} products={await fetchProducts(category.slug)} />
    </>
  );
}
