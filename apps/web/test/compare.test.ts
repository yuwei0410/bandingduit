import { expect, test } from 'vitest';
import { parseCompare } from '../src/lib/compare';
import { cards } from './fixtures';

const slugs = (param: string | null) => parseCompare(param, cards).map((c) => c.slug);

test('keeps order, drops unknown and repeats, caps at 3', () => {
  expect(slugs('awan-lite,nope,awan-lite,rimba-fuel,ombak-online,pelangi-voyager'))
    .toEqual(['awan-lite', 'rimba-fuel', 'ombak-online']);
});

test.each([null, '', ',,,'])('nothing selected: %s', (param) => {
  expect(slugs(param)).toEqual([]);
});
