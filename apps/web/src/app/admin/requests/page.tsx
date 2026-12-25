import type { Metadata } from 'next';
import Link from 'next/link';
import { RevealButton } from '@/components/RevealButton';
import { adminPageData, type Viewer } from '@/lib/admin-api';

export const metadata: Metadata = { title: 'Callback requests' };
export const maxDuration = 120;

interface CallbackRequest {
  id: string;
  name: string;
  maskedPhone: string;
  maskedEmail: string;
  productName: string;
  createdAt: string;
  announced: boolean;
  reveals: { login: string; at: string }[];
}

const malaysianTime = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur',
});
const formatTime = (iso: string) => malaysianTime.format(new Date(iso));

export default async function RequestsPage() {
  const { viewer, callbackRequests } = await adminPageData<{
    viewer: Viewer;
    callbackRequests: CallbackRequest[];
  }>(`{ viewer { role login } callbackRequests {
    id name maskedPhone maskedEmail productName createdAt announced reveals { login at } } }`);
  const isOwner = viewer.role === 'OWNER';

  return (
    <section>
      <h1>Callback requests</h1>
      <p className="message">
        {isOwner
          ? 'The newest 100 of the last 30 days. Older ones are deleted. Every reveal is recorded.'
          : 'Demo admin: these are made-up samples. Phone and email stay masked.'}
      </p>
      {callbackRequests.length === 0 && <p>No requests in the last 30 days.</p>}
      <ul className="grid requests">
        {callbackRequests.map((request) => (
          <li key={request.id} className="card">
            <h2>{request.name}</h2>
            <p>{request.maskedPhone}<br />{request.maskedEmail}</p>
            <p>{request.productName}<br />{formatTime(request.createdAt)}</p>
            {!request.announced && <p><span className="tag">Not on Discord yet</span></p>}
            {request.reveals.map(({ login, at }) => (
              <p key={at} className="hint">Revealed by {login}, {formatTime(at)}</p>
            ))}
            {isOwner && <RevealButton id={request.id} name={request.name} />}
          </li>
        ))}
      </ul>
      <p><Link href="/admin">Back to admin</Link></p>
    </section>
  );
}
