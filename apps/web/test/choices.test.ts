import { categoryBySlug } from '@bandingduit/catalogue';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NO_CHOICES, readChoices } from '../src/lib/choices';
import { products } from './fixtures';

const category = categoryBySlug('cards')!;
const read = (saved: string) => readChoices(saved, category, products);

beforeEach(() => vi.resetModules()); // the choices module remembers what it read
afterEach(() => vi.unstubAllGlobals());

/** What one browser tab keeps. */
function tab(entries: Record<string, string> = {}) {
  const kept = new Map(Object.entries(entries));
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  return kept;
}

test('reads back what was saved', () => {
  const saved = {
    chosen: { maxFee: '100', income: '60,000', cashbackOnly: true, travelOnly: true },
    picked: ['hlb-wise'],
  };
  expect(read(JSON.stringify(saved))).toEqual(saved);
});

const readType = (type: unknown) =>
  readChoices(JSON.stringify({ chosen: { type } }), categoryBySlug('investments')!, []).chosen;

test.each(['Trading app', 'Robo-advisor'])('keeps a saved choice from a drop-down: %s', (type) => {
  expect(readType(type)).toEqual({ type });
});

test.each(['Bank', '', 'trading app', true, 1, ['Trading app'], null])(
  'ignores a saved choice that the drop-down does not offer: %j',
  (type) => expect(readType(type)).toEqual({}),
);

test('forgets products that no longer exist and keeps at most 3', () => {
  const picked = ['awan-lite', 'hlb-wise', 'rhb-shell-visa', 'maybank-2-gold', 'pb-quantum-visa'];
  expect(read(JSON.stringify({ picked })))
    .toEqual({ ...NO_CHOICES, picked: ['hlb-wise', 'rhb-shell-visa', 'maybank-2-gold'] });
});

test.each([
  '', 'not json', 'null', '7',
  '{"picked":"hlb-wise","chosen":{"maxFee":5,"travelOnly":"yes","other":true}}',
  '{"chosen":"maxFee"}',
])('damaged data means no choices: %s', (saved) => expect(read(saved)).toEqual(NO_CHOICES));

test('each category keeps its own choices', async () => {
  const kept = tab();
  const { saveChoices, savedChoices } = await import('../src/lib/choices');
  const mine = { chosen: { maxFee: '100' }, picked: ['hlb-wise'] };
  saveChoices('cards', mine);
  expect(savedChoices('savings')).toBe('');
  expect(read(savedChoices('cards'))).toEqual(mine);
  expect([...kept.keys()]).toEqual(['choices:cards']);
});

test('choices that the old website saved are not read', async () => {
  tab({ 'card-choices': '{"maxFee":"100","picked":["awan-lite"]}' });
  const { savedChoices } = await import('../src/lib/choices');
  expect(savedChoices('cards')).toBe('');
});

test('a tab that already has choices gives them back', async () => {
  tab({ 'choices:cards': '{"picked":["hlb-wise"]}' });
  const { savedChoices } = await import('../src/lib/choices');
  expect(read(savedChoices('cards')).picked).toEqual(['hlb-wise']);
});

test('a browser that blocks storage remembers until the page is reloaded', async () => {
  const blocked = () => { throw new Error('blocked'); };
  vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked });
  const { saveChoices, savedChoices, subscribe } = await import('../src/lib/choices');
  const listener = vi.fn();
  subscribe(listener);
  expect(savedChoices('cards')).toBe('');
  saveChoices('cards', { chosen: {}, picked: ['hlb-wise'] });
  expect(read(savedChoices('cards')).picked).toEqual(['hlb-wise']);
  expect(listener).toHaveBeenCalledTimes(1);
});
