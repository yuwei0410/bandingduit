import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Announcer, createAnnouncer, readWebhookConfig } from '../src/callback/announce';
import type { Db } from '../src/db/client';
import { callbackRequests, cards, products } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
import { admin, visitorPass } from './session';

const secret = 'webhook-secret-that-is-long-enough-1';
let db: Db;
let close: () => Promise<void>;
let discord: Server; // stands in for Discord
let url: string;
let received: { body: string; headers: IncomingHttpHeaders }[];
let answers: number[]; // the next answers; after those, 204
let announcers: Announcer[];
let apis: TestApi[];
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  received = [];
  answers = [];
  announcers = [];
  apis = [];
  log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  discord = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      received.push({ body, headers: request.headers });
      response.writeHead(answers.shift() ?? 204).end();
    });
  });
  await new Promise<void>((resolve) => discord.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(discord.address() as AddressInfo).port}/private-part`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  announcers.forEach((announcer) => announcer.stop());
  await Promise.all(announcers.map((announcer) => announcer.run())); // lets a running one finish
  announcers.forEach((announcer) => announcer.stop());
  apis.forEach((api) => api.stop());
  discord.close();
  await close();
});

function announcer(pausesMs: number[] = []): Announcer {
  const made = createAnnouncer(db, { url, secret }, pausesMs);
  announcers.push(made);
  return made;
}
async function start(withAnnouncer?: Announcer): Promise<TestApi> {
  const api = await listen(createApp(db, admin, withAnnouncer));
  apis.push(api);
  return api;
}
async function send(api: TestApi, cardSlug = 'awan-lite') {
  const input = {
    id: randomUUID(), name: 'Aisyah Test', phone: '0123456789', email: 'aisyah@example.com', cardSlug,
    attempt: 1,
  };
  const { data } = await api.ask(
    'mutation ($input: CallbackInput!) { r: requestCallback(input: $input) { saved } }',
    await visitorPass(), { input },
  );
  expect(data.r).toEqual({ saved: true });
}
async function addWaiting(count: number, daysAgo = 0) {
  const [{ id: cardId }] = await db.select().from(cards).limit(1);
  await db.insert(callbackRequests).values(Array.from({ length: count }, () => ({
    id: randomUUID(), name: 'A', phone: '0123456789', email: 'a@example.com', cardId, visitor: 'v',
    attempt: 1, createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
  })));
}
const waiting = async () =>
  (await db.select().from(callbackRequests)).filter(({ announcedAt }) => !announcedAt).length;

test('a saved request is announced without personal details', async () => {
  await send(await start(announcer()));
  await vi.waitFor(async () => expect(await waiting()).toBe(0));
  expect(received).toHaveLength(1);
  expect(JSON.parse(received[0].body)).toEqual({
    content: 'New demo callback request about Awan Lite. Open Admin to see it.',
    allowed_mentions: { parse: [] },
  });
});

test('a request about a product is announced with its name', async () => {
  await addWaiting(1);
  const [{ id: productId }] = await db.select().from(products).where(eq(products.slug, 'hlb-wise'));
  await db.update(callbackRequests).set({ productId, cardId: null });
  await announcer().run();
  expect(received.map(({ body }) => (JSON.parse(body) as { content: string }).content))
    .toEqual(['New demo callback request about HLB WISE. Open Admin to see it.']);
});

test('the signature proves who sent the message and when', async () => {
  await addWaiting(1);
  await announcer().run();
  const { body, headers } = received[0];
  const time = headers['x-bandingduit-timestamp'] as string;
  expect(Math.abs(Date.now() / 1000 - Number(time))).toBeLessThan(5);
  const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');
  expect(headers['x-bandingduit-signature']).toBe(`sha256=${signature}`);
  expect(headers['content-type']).toBe('application/json');
});

test('Discord being down does not affect the visitor, and its address is not logged', async () => {
  answers = [500];
  await send(await start(announcer())); // checks that it was saved
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  expect(await waiting()).toBe(1);
  expect(JSON.stringify(log.mock.calls)).toContain('500');

  url = 'http://127.0.0.1:1/private-part'; // nobody listens here
  await announcer().run();
  expect(await waiting()).toBe(1);
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toContain('private-part');
});

test('a failed message is tried again', async () => {
  answers = [429];
  await addWaiting(1);
  await announcer([10]).run();
  await vi.waitFor(async () => expect(await waiting()).toBe(0));
  expect(received).toHaveLength(2);
});

test('it gives up after the last pause, until the next request', async () => {
  answers = [500, 500, 500];
  await addWaiting(1);
  const patient = announcer([10, 10]);
  await patient.run();
  await vi.waitFor(() => expect(received).toHaveLength(3));
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(received).toHaveLength(3);
  await patient.run();
  expect(await waiting()).toBe(0);
});

test('a long queue is sent completely, although Discord slows it down', async () => {
  answers = [204, 429, 204, 429, 204, 429];
  await addWaiting(5);
  await announcer([10]).run();
  await vi.waitFor(async () => expect(await waiting()).toBe(0));
  expect(received).toHaveLength(8);
});

test('messages left from before a restart are sent, but not those over 30 days old', async () => {
  await addWaiting(2);
  await addWaiting(1, 31);
  await announcer().run();
  expect(received).toHaveLength(2);
  expect(await waiting()).toBe(1);
});

test('daily upkeep sends what is waiting', async () => {
  await addWaiting(1);
  const api = await start(announcer());
  await api.ask('mutation { upkeep }', await visitorPass());
  await vi.waitFor(async () => expect(await waiting()).toBe(0));
});

test('requests at the same moment are announced once each', async () => {
  const api = await start(announcer());
  await Promise.all([send(api), send(api, 'awan-miles'), send(api, 'rimba-fuel')]);
  await vi.waitFor(async () => expect(await waiting()).toBe(0));
  expect(received.map(({ body }) => body).sort()).toEqual([
    expect.stringContaining('Awan Lite'), expect.stringContaining('Awan Miles'),
    expect.stringContaining('Rimba Fuel'),
  ]);
});

test('a database problem is logged and never stops the API', async () => {
  const broken = announcer();
  await db.execute('alter table callback_requests rename to gone');
  await broken.run();
  expect(log).toHaveBeenCalledTimes(1);
  await db.execute('alter table gone rename to callback_requests');
});

test('without settings the form still works', async () => {
  await send(await start());
  expect(received).toEqual([]);
});

test('settings are checked and never printed', () => {
  const good = 'https://discord.com/api/webhooks/1/abc';
  expect(readWebhookConfig({ DISCORD_WEBHOOK_URL: good, WEBHOOK_SECRET: secret }))
    .toEqual({ url: good, secret });
  expect(log).not.toHaveBeenCalled();
  const wrong = [
    {}, { DISCORD_WEBHOOK_URL: good }, { WEBHOOK_SECRET: secret },
    { DISCORD_WEBHOOK_URL: good, WEBHOOK_SECRET: 'too-short' },
    { DISCORD_WEBHOOK_URL: 'http://discord.com/api/webhooks/1/abc', WEBHOOK_SECRET: secret },
    { DISCORD_WEBHOOK_URL: 'https://discord.com.evil.test/api/webhooks/1/abc', WEBHOOK_SECRET: secret },
  ];
  for (const env of wrong) expect(readWebhookConfig(env)).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(wrong.length);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/abc|too-short|long-enough/);
});
