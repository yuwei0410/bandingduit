import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchGuides } from '@/lib/api';

export const revalidate = 300;
export const metadata: Metadata = { title: 'Guides' };

export default async function GuidesPage() {
  const guides = await fetchGuides();
  return (
    <>
      <h1>Guides</h1>
      <div className="grid">
        {guides.map((guide) => (
          <article key={guide.slug} className="card">
            <h2><Link href={`/guides/${guide.slug}`}>{guide.title}</Link></h2>
            <p>{guide.summary}</p>
          </article>
        ))}
      </div>
    </>
  );
}
