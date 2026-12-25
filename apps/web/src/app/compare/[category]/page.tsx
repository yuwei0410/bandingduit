import { CATEGORIES, categoryBySlug } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CompareTable } from '@/components/CompareTable';
import { fetchProducts } from '@/lib/api';

export const revalidate = 300;
export const dynamicParams = false; // only the categories that exist

type Props = { params: Promise<{ category: string }> };

export const generateStaticParams = () => CATEGORIES.map(({ slug }) => ({ category: slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = categoryBySlug((await params).category);
  return { title: category && `Compare ${category.many}` };
}

export default async function ComparePage({ params }: Props) {
  const category = categoryBySlug((await params).category);
  if (!category) notFound();
  const products = await fetchProducts(category.slug);

  return (
    <>
      <h1>Compare {category.many}</h1>
      <Suspense fallback={<p>Loading your selection…</p>}>
        <CompareTable category={category.slug} products={products} />
      </Suspense>
    </>
  );
}
