import { z } from 'zod';
import { text } from '../admin/input';

/** "+60 (0)12-345 6789" becomes "0123456789". */
const cleanPhone = (phone: string) =>
  phone.replace(/[\s\p{Pd}.()]/gu, '').replace(/^\+?600?/, '0');

const EMAIL = 'Enter an email address, such as name@example.com.';

export const callbackInput = z.object({
  id: z.uuid(),
  name: text(80),
  phone: z.string().transform(cleanPhone).pipe(
    z.string().regex(/^01\d{8,9}$/, 'Enter a Malaysian mobile number, such as 012-345 6789.'),
  ),
  email: z.string().trim().pipe(z.email(EMAIL).max(254, EMAIL)),
  cardSlug: z.string(),
});
