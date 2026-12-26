import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { slugify } from '../src/admin/input';
import type { Db } from '../src/db/client';
import { guides } from '../src/db/schema';
import { seed } from '../src/db/seed';
import { createApp } from '../src/server';
import { listen, resetTestDb, type TestApi } from './helpers';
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

const GUIDE = { title: 'A new guide', summary: 'Short.', body: 'One.\n\nTwo.', visible: true };

const RESULT = '{ slug problems { field message } }';
const MUTATIONS = {
  createGuide: `mutation ($input: GuideInput!) { r: createGuide(input: $input) ${RESULT} }`,
  updateGuide: `mutation ($slug: String!, $input: GuideInput!) { r: updateGuide(slug: $slug, input: $input) ${RESULT} }`,
};
type Saved = { slug: string | null; problems: { field: string; message: string }[] };

async function save(name: keyof typeof MUTATIONS, input: object, slug?: string): Promise<Saved> {
  const { data, errors } = await api.ask(MUTATIONS[name], await ownerSession(), { input, slug });
  expect(errors).toBeUndefined();
  return data.r as Saved;
}
const fields = (saved: Saved) => saved.problems.map(({ field }) => field).sort();
const guide = async (slug: string) =>
  (await db.select().from(guides).where(eq(guides.slug, slug)))[0];

test('only the owner can save', async () => {
  const before = await db.select().from(guides);
  for (const [session, code] of [
    [await demoSession(), 'FORBIDDEN'], [await strangerSession(), 'FORBIDDEN'],
    [undefined, 'UNAUTHENTICATED'],
  ] as const) {
    for (const [name, mutation] of Object.entries(MUTATIONS)) {
      const { errors } = await api.ask(mutation, session, { input: GUIDE, slug: 'cashback-vs-points' });
      expect(errors?.[0].extensions?.code, name).toBe(code);
    }
  }
  expect(await db.select().from(guides)).toEqual(before);
});

test('two guides cannot share a name', async () => {
  await save('createGuide', GUIDE);
  expect((await save('createGuide', GUIDE)).problems)
    .toEqual([{ field: 'title', message: 'A guide with this title already exists.' }]);
});

test('an unknown guide is refused, not created', async () => {
  expect((await save('updateGuide', GUIDE, 'nope')).problems)
    .toEqual([{ field: '', message: 'This guide no longer exists.' }]);
  expect(await db.select().from(guides)).toHaveLength(5);
});

test('text pasted from Word is cleaned', async () => {
  const body = '\uFEFFA\r\n\r\n \t \r\n\r\n  B\u0000  \r\nC\n';
  expect(await save('updateGuide', { ...GUIDE, body }, 'cashback-vs-points'))
    .toEqual({ slug: 'cashback-vs-points', problems: [] });
  expect((await guide('cashback-vs-points')).body).toBe('A\n\nB\nC');
});

test('the longest guide fits and a longer one is explained', async () => {
  const saved = await save('createGuide', { ...GUIDE, body: '好'.repeat(8_000) });
  expect(saved).toEqual({ slug: 'a-new-guide', problems: [] });
  expect(fields(await save('createGuide', { ...GUIDE, title: 'Other', body: 'x'.repeat(8_001) })))
    .toEqual(['body']);
});

test('edits survive a restart', async () => {
  await save('updateGuide', { ...GUIDE, title: 'Edited', visible: false }, 'cashback-vs-points');
  await seed(db);
  expect(await guide('cashback-vs-points')).toMatchObject({ title: 'Edited', visible: false });
});

test('web addresses are made from names', () => {
  expect(slugify('  Kad É-Dagang & Co. ')).toBe('kad-e-dagang-co');
  expect(slugify('你好')).toBe('');
  expect(slugify(`${'a'.repeat(79)} b`)).toBe('a'.repeat(79));
});
