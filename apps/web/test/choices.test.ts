import { expect, test } from 'vitest';
import { NO_CHOICES, readChoices } from '../src/lib/choices';
import { cards } from './fixtures';

test('reads back what was saved', () => {
  const saved = {
    maxFee: '100', income: '60,000', cashbackOnly: true, travelOnly: true, picked: ['awan-lite'],
  };
  expect(readChoices(JSON.stringify(saved), cards)).toEqual(saved);
});

test('forgets cards that no longer exist and keeps at most 3', () => {
  const picked = ['gone', 'awan-lite', 'rimba-fuel', 'ombak-online', 'awan-miles'];
  expect(readChoices(JSON.stringify({ picked }), cards)).toEqual({
    ...NO_CHOICES, picked: ['awan-lite', 'rimba-fuel', 'ombak-online'],
  });
});

test.each(['', 'not json', 'null', '7', '{"picked":"awan-lite","maxFee":5,"travelOnly":"yes"}'])(
  'damaged data means no choices: %s',
  (saved) => expect(readChoices(saved, cards)).toEqual(NO_CHOICES),
);
