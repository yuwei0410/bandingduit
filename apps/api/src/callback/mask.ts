/** Splits a stored phone such as 0123456789 into its prefix, middle and last 4 digits. */
const parts = (phone: string) => [phone.slice(0, 3), phone.slice(3, -4), phone.slice(-4)] as const;

/** 0123454567 becomes "01X-XXX 4567". */
export function maskPhone(phone: string): string {
  const [, middle, last] = parts(phone);
  return `01X-${'X'.repeat(middle.length)} ${last}`;
}

/** 0123454567 becomes "012-345 4567". */
export function formatPhone(phone: string): string {
  const [prefix, middle, last] = parts(phone);
  return `${prefix}-${middle} ${last}`;
}

/** Always 3 stars, so that the length stays private too. */
export const maskEmail = (email: string): string =>
  `${email[0]}***${email.slice(email.lastIndexOf('@'))}`;
