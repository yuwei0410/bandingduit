import type { Metadata } from 'next';
import { AskForm } from '@/components/AskForm';
import { WakeOnUse } from '@/components/WakeOnUse';
import { wakeAddress } from '@/lib/wake';

export const maxDuration = 240; // two sleeping services wake up one after the other
export const metadata: Metadata = {
  title: 'Ask about products and guides',
  description: 'Ask a question and get an answer from this demo site\'s products and guides.',
};

export default function AskPage() {
  return (
    <section>
      <h1>Ask about products and guides</h1>
      <p className="message">
        Answers are written by AI from this site&apos;s products and guides, and can be wrong. For
        adults only. Please do not type personal details: questions go to Google, which may use them
        to improve its products.
      </p>
      <WakeOnUse url={wakeAddress('/wake')}><AskForm /></WakeOnUse>
    </section>
  );
}
