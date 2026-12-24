import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Request sent', robots: { index: false } };

export default function ThanksPage() {
  return (
    <section>
      <h1>Request sent</h1>
      <p>
        Thank you. Your demo request was saved. Nobody will call you, and it is deleted after 30
        days.
      </p>
      <p><Link href="/cards">Back to all cards</Link></p>
    </section>
  );
}
