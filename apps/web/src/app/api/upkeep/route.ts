import { changeOnce } from '@/lib/ask-api';
import { visitorPass } from '@/lib/visitor';

export const maxDuration = 120; // the API can take a minute to wake up

/**
 * Asks the API to delete old callback requests and send waiting messages. Vercel calls this once a
 * day (see vercel.json). It is open to everyone on purpose: more often does no harm, and a
 * forgotten password here would quietly stop the deleting.
 */
export async function POST(): Promise<Response> {
  try {
    const pass = await visitorPass('upkeep');
    await changeOnce('mutation { upkeep }', {}, {
      cache: 'no-store', headers: { authorization: `Bearer ${pass}` },
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error('Upkeep failed:', (error as Error).message);
    return new Response(null, { status: 503 });
  }
}
