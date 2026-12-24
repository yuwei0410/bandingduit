'use client';

import { type ReactNode, useRef } from 'react';
import { wakeUp } from '@/lib/wake';

const AGAIN_AFTER_MS = 10 * 60_000; // services fall asleep after 15 quiet minutes

/** Wakes the services as soon as somebody starts using the form inside, so that sending is quick. */
export function WakeOnUse({ url, children }: { url?: string; children: ReactNode }) {
  const last = useRef<number>(undefined);
  function wake() {
    if (!url || (last.current && Date.now() - last.current < AGAIN_AFTER_MS)) return;
    last.current = Date.now();
    void wakeUp(url);
  }
  return <div onFocus={wake}>{children}</div>;
}
