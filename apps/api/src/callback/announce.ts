import { createHmac } from 'node:crypto';
import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import { MIN_SECRET_LENGTH } from '../auth';
import type { Db } from '../db/client';
import { callbackRequests, cards, products } from '../db/schema';
import { EXPIRY, productName } from './repo';

const DISCORD = 'https://discord.com/api/webhooks/';
const TIMEOUT_MS = 10_000;
const PAUSES_MS = [10_000, 60_000, 300_000];

export interface WebhookConfig {
  /** Anyone who knows this address can post to the channel, so it is never logged. */
  url: string;
  /** Signs the messages. Discord ignores signatures; a receiver of our own could check them. */
  secret: string;
}

export interface Announcer {
  /** Sends every waiting message. It never fails: what cannot be sent stays waiting. */
  run(): Promise<void>;
  stop(): void;
}

/** Reads the Discord settings. Without them requests are still saved, just not announced. */
export function readWebhookConfig(env: NodeJS.ProcessEnv): WebhookConfig | undefined {
  const { DISCORD_WEBHOOK_URL: url = '', WEBHOOK_SECRET: secret = '' } = env;
  if (url.startsWith(DISCORD) && secret.length >= MIN_SECRET_LENGTH) return { url, secret };
  console.warn(`Discord messages are off: DISCORD_WEBHOOK_URL must start with ${DISCORD} and `
    + `WEBHOOK_SECRET needs ${MIN_SECRET_LENGTH} characters or more.`);
  return undefined;
}

/** Tells Discord that there is a request. Personal details stay here. */
async function post({ url, secret }: WebhookConfig, about: string): Promise<void> {
  const body = JSON.stringify({
    content: `New demo callback request about ${about}. Open Admin to see it.`,
    allowed_mentions: { parse: [] },
  });
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-bandingduit-timestamp': String(time),
      'x-bandingduit-signature': `sha256=${signature}`,
    },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => undefined); // the error could hold the address
  if (!response?.ok) throw new Error(`Discord answered ${response?.status ?? 'nothing'}`);
}

export function createAnnouncer(
  db: Db,
  config: WebhookConfig,
  pausesMs: number[] = PAUSES_MS,
): Announcer {
  let queue = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;

  /** Sends what is waiting, oldest first, and tries again later from the first failure on. */
  async function sendWaiting(failures: number): Promise<void> {
    clearTimeout(timer);
    let sent = 0;
    try {
      const { id, createdAt, announcedAt } = callbackRequests;
      const waiting = await db.select({ id, productName }).from(callbackRequests)
        .leftJoin(products, eq(callbackRequests.productId, products.id))
        .leftJoin(cards, eq(callbackRequests.cardId, cards.id))
        .where(and(isNull(announcedAt), gt(createdAt, EXPIRY)))
        .orderBy(asc(createdAt));
      for (const request of waiting) {
        await post(config, request.productName);
        await db.update(callbackRequests).set({ announcedAt: new Date() })
          .where(eq(id, request.id));
        sent++;
      }
    } catch (error) {
      console.warn('Announcing a request failed:', (error as Error).message);
      const pause = pausesMs[sent ? 0 : failures];
      // After the last pause, the next request, restart or daily upkeep tries again.
      if (pause === undefined || stopped) return;
      timer = setTimeout(() => void enqueue(sent ? 1 : failures + 1), pause);
    }
  }

  // One after another, so that no message is sent by two runs at once.
  const enqueue = (failures: number) => (queue = queue.then(() => sendWaiting(failures)));

  return {
    run: () => enqueue(0),
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
