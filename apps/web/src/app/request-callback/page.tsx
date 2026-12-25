import { CATEGORIES } from '@bandingduit/catalogue';
import type { Metadata } from 'next';
import { CallbackForm } from '@/components/CallbackForm';
import { WakeOnUse } from '@/components/WakeOnUse';
import { fetchProducts } from '@/lib/api';
import { wakeAddress } from '@/lib/wake';

export const revalidate = 300;
export const maxDuration = 120; // the API can take a minute to wake up
export const metadata: Metadata = {
  title: 'Request a callback',
  description: 'A demo form. Please enter made-up details. Nobody will call you.',
};

export default async function RequestCallbackPage() {
  const lists = await Promise.all(CATEGORIES.map(async ({ slug: category, name }) => ({
    name,
    products: (await fetchProducts(category)).map(({ slug, name }) => ({ slug, name })),
  })));
  const groups = lists.filter(({ products }) => products.length > 0);
  return (
    <section>
      <h1>Request a callback</h1>
      <p className="message">
        This is a demo. Please enter made-up details, not your real ones. Nobody will call you. We
        are not connected to any company listed here, and nothing is sent to them. Requests are
        deleted after 30 days.
      </p>
      <WakeOnUse url={wakeAddress('/health')}><CallbackForm groups={groups} /></WakeOnUse>
    </section>
  );
}
