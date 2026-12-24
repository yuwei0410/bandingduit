import { expect, test } from 'vitest';
import { formatPhone, maskEmail, maskPhone } from '../src/callback/mask';

test('phones show only their last 4 digits', () => {
  expect(maskPhone('0123454567')).toBe('01X-XXX 4567');
  expect(maskPhone('01112345678')).toBe('01X-XXXX 5678');
});

test('emails show only their first letter and the part after the @', () => {
  expect(maskEmail('aisyah@example.com')).toBe('a***@example.com');
  expect(maskEmail('a@example.com')).toBe('a***@example.com');
});

test('revealed phones are easy to read', () => {
  expect(formatPhone('0123456789')).toBe('012-345 6789');
  expect(formatPhone('01112345678')).toBe('011-1234 5678');
});
