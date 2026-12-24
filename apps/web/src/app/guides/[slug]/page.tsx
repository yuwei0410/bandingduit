import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchGuide, fetchGuides } from '@/lib/api';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await fetchGuides()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = await fetchGuide((await params).slug);
  return guide ? { title: guide.title, description: guide.summary } : {};
}

export default async function GuidePage({ params }: Props) {
  const guide = await fetchGuide((await params).slug);
  if (!guide) notFound();

  return (
    <article className="prose">
      <h1>{guide.title}</h1>
      {/* Text pasted from Word has one line break between paragraphs, not an empty line. */}
      {guide.body.split(/\n+/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      <p><Link href="/guides">Back to all guides</Link></p>
    </article>
  );
}
