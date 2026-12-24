import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Db } from '../src/db/client';
import { cards, guides } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { type Answer, listen, resetTestDb, type TestApi } from './helpers';
import { admin, demoSession, ownerSession, strangerSession } from './session';

let db: Db;
let close: () => Promise<void>;
let api: TestApi;

beforeEach(async () => {
  ({ db, close } = await resetTestDb());
  await seed(db);
  api = await listen(createApp(db, admin));
});

afterEach(async () => {
  api.stop();
  await close();
});

const ALL = '{ adminCards { visible card { slug } } }';
const codeOf = async (answer: Promise<Answer>) => (await answer).errors?.[0]?.extensions?.code;

test('visitors cannot read admin data', async () => {
  for (const query of [ALL, '{ adminGuides { visible } }', '{ adminCard(slug: "awan-lite") { visible } }',
    '{ adminGuide(slug: "cashback-vs-points") { visible } }', '{ banks { slug } }']) {
    expect(await codeOf(api.ask(query)), query).toBe('UNAUTHENTICATED');
  }
});

test('a stranger with a GitHub account cannot read it either', async () => {
  expect(await codeOf(api.ask(ALL, await strangerSession()))).toBe('FORBIDDEN');
});

test('everyone can ask who they are', async () => {
  const question = '{ viewer { role login } }';
  expect((await api.ask(question)).data.viewer).toEqual({ role: 'NONE', login: null });
  expect((await api.ask(question, await ownerSession())).data.viewer)
    .toEqual({ role: 'OWNER', login: 'yuwei0410' });
});

test('owner and demo see hidden cards and guides, visitors do not', async () => {
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  await db.update(guides).set({ visible: false }).where(eq(guides.slug, 'cashback-vs-points'));
  for (const session of [await ownerSession(), await demoSession()]) {
    const { data } = await api.ask(
      `{ adminCards { visible card { slug } } adminGuides { visible guide { slug } } banks { slug }
         adminCard(slug: "awan-lite") { visible card { name } }
         adminGuide(slug: "cashback-vs-points") { visible }
         cards { slug } guides { slug } card(slug: "awan-lite") { slug } }`, session);
    expect(data.adminCards).toHaveLength(12);
    expect(data.adminCards).toContainEqual({ visible: false, card: { slug: 'awan-lite' } });
    expect(data.adminGuides).toHaveLength(5);
    expect(data.banks).toHaveLength(4);
    expect(data.adminCard).toEqual({ visible: false, card: { name: 'Awan Lite' } });
    expect(data.adminGuide).toEqual({ visible: false });
    expect(data.cards).toHaveLength(11);
    expect(data.guides).toHaveLength(4);
    expect(data.card).toBeNull();
  }
});

test('without a secret the public site still works and admin stays closed', async () => {
  const plain = await listen(createApp(db));
  expect((await plain.ask('{ cards { slug } }')).data.cards).toHaveLength(12);
  expect(await codeOf(plain.ask(ALL, await ownerSession()))).toBe('UNAUTHENTICATED');
  plain.stop();
});
