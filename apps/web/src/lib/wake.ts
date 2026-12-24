const TRIES = 12;
const PAUSE_MS = 5_000;

/** Where a browser can wake the API. Undefined when browsers cannot reach it, as inside Docker. */
export function wakeAddress(path: '/health' | '/wake'): string | undefined {
  const url = URL.parse(process.env.API_URL ?? '');
  if (url?.protocol !== 'https:' && url?.hostname !== 'localhost') return undefined;
  return new URL(path, url).href;
}

/**
 * Runs in the visitor's browser, because hosting does not always start a sleeping service for calls
 * from our own servers. It only calls: nothing typed, no cookies and no page address are sent.
 */
export async function wakeUp(url: string): Promise<void> {
  for (let left = TRIES; left > 0; left--) {
    const response = await fetch(url, {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    }).catch(() => undefined);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}
