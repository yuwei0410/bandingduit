import { CATEGORIES } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { DemoNotice } from '@/components/DemoNotice';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'BandingDuit: compare credit cards (demo)', template: '%s | BandingDuit demo' },
  description: 'A portfolio demo that compares made-up Malaysian credit cards.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-MY">
      <body>
        <DemoNotice />
        <header>
          <Link href="/" className="brand">BandingDuit</Link>
          <nav aria-label="Main">
            {CATEGORIES.map(({ slug, name }) => <Link key={slug} href={`/${slug}`}>{name}</Link>)}
            <Link href="/guides">Guides</Link>
            <Link href="/ask">Ask</Link>
            <Link href="/request-callback">Request a callback</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <Link href="/admin" prefetch={false}>Admin (demo available)</Link>
        </footer>
      </body>
    </html>
  );
}
