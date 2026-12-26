import { CATEGORIES, show } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SourceLine } from '@/components/SourceLine';
import { fetchProduct, fetchProducts } from '@/lib/api';

export const revalidate = 300;

type Props = { params: Promise<{ category: string; slug: string }> };

export async function generateStaticParams() {
  const lists = await Promise.all(CATEGORIES.map(async ({ slug: category }) =>
    (await fetchProducts(category)).map(({ slug }) => ({ category, slug }))));
  return lists.flat();
}

/**
 * The category is checked first, so that a stray address never reaches the API. Only listed categories
 * have pages: one that is merely described, for the API, must not open yet.
 */
async function find(params: Props['params']) {
  const { category: wanted, slug } = await params;
  const category = CATEGORIES.find(({ slug }) => slug === wanted);
  if (!category) return null;
  const product = await fetchProduct(category.slug, slug);
  return product && { category, product };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params);
  return found ? { title: found.product.name, description: found.product.summary } : {};
}

export default async function ProductPage({ params }: Props) {
  const found = await find(params);
  if (!found) notFound();
  const { category, product } = found;

  return (
    <article className="prose">
      <p className="provider">{product.provider}</p>
      <h1>{product.name}</h1>
      <p>{product.summary}</p>
      <h2>Benefits</h2>
      <ul>
        {product.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}
      </ul>
      <h2>Costs and requirements</h2>
      <dl>
        {category.details.map((detail) => (
          <div key={detail.key}>
            <dt>{detail.label}</dt>
            <dd>{show(detail, product.details)}</dd>
          </div>
        ))}
      </dl>
      <SourceLine product={product} />
      <p>
        <Link href={`/request-callback?product=${product.slug}`}>
          Request a callback about this {category.one} (demo)
        </Link>
      </p>
      <p><Link href={`/${category.slug}`}>Back to all {category.many}</Link></p>
    </article>
  );
}
