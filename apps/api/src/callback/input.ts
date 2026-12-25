import { z } from 'zod';
import { text } from '../admin/input';

// \p{Cf} are invisible marks, which copying from a phone's contacts can add.
/** "+60 (0)12-345 6789" becomes "0123456789". */
const cleanPhone = (phone: string) =>
  phone.replace(/[\s\p{Pd}\p{Cf}.()]/gu, '').replace(/^(\+|00)?600?/, '0');

const EMAIL = 'Enter an email address, such as name@example.com.';

export const callbackInput = z.object({
  id: z.uuid(),
  attempt: z.number().int().min(1),
  name: text(80),
  phone: z.string().transform(cleanPhone).pipe(
    z.string().regex(/^01\d{8,9}$/, 'Enter a Malaysian mobile number, such as 012-345 6789.'),
  ),
  email: z.string().transform((email) => email.replace(/\p{Cf}/gu, '').trim()).pipe(z.email(EMAIL).max(254, EMAIL)),
  productSlug: z.string().nullish(),
  cardSlug: z.string().nullish(), // from the first version of the website
});
