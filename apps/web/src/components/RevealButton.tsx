'use client';

import { useState, useTransition } from 'react';
import { reveal } from '@/app/admin/requests/actions';

/** Shows the full phone and email of one request, until the page is left or refreshed. */
export function RevealButton({ id, name }: { id: string; name: string }) {
  const [{ contact, message }, setResult] = useState<Awaited<ReturnType<typeof reveal>>>({});
  const [pending, startTransition] = useTransition();

  const show = () =>
    startTransition(async () => {
      const result = await reveal(id).catch(() => ({
        message: 'The website did not answer. The reveal may have been recorded. Please try again.',
      }));
      setResult(result);
    });

  return (
    <div>
      <div role="status">
        {contact && <p>{contact.phone}<br />{contact.email}</p>}
        {message && !pending && <p className="problem">{message}</p>}
        {pending && (
          <p className="message slow">Waking up the service. This can take a minute.</p>
        )}
      </div>
      {!contact && (
        <button
          type="button"
          onClick={show}
          disabled={pending}
          aria-label={`Reveal phone and email of ${name}`}
        >
          {pending ? 'Revealing…' : 'Reveal phone and email'}
        </button>
      )}
    </div>
  );
}
