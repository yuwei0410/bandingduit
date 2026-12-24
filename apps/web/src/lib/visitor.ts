import { createHmac } from 'node:crypto';
import { hasSecret, secret, signNote } from './session';

/**
 * Vouches for a visitor to the API, which limits how often one visitor may send something.
 * It carries a keyed hash, so the internet address itself is never passed on or stored.
 */
export async function visitorPass(address: string | null): Promise<string> {
  if (!hasSecret()) throw new Error('SESSION_SECRET is missing or too short');
  const subject = createHmac('sha256', secret())
    .update(`visitor:${address ?? 'unknown'}`).digest('base64url').slice(0, 22);
  return signNote({ audience: 'bandingduit-visitor', subject, seconds: 5 * 60 });
}

/** Vouches for the visitor who sent this request. */
export function passForRequest(headers: Headers): Promise<string> {
  // Vercel sets this header itself, so a visitor cannot make one up.
  return visitorPass(headers.get('x-forwarded-for')?.split(',')[0].trim() || null);
}
