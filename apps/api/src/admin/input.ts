import { z } from 'zod';

export interface Problem { field: string; message: string }

/** Turns a name into the last part of a web address: "Kad É-Dagang" becomes "kad-e-dagang". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '');
}

// Invisible characters that pasted text can contain. Postgres refuses some of them.
const withoutControls = (text: string) => text.replace(/[^\P{Cc}\n\t]/gu, '');
const oneLine = (text: string) => withoutControls(text).replace(/\s+/g, ' ').trim();
const paragraphs = (text: string) =>
  withoutControls(text.replace(/\r\n?/g, '\n'))
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** A required line of text. */
export const text = (max: number, clean = oneLine) =>
  z.string().transform(clean).pipe(
    z.string().min(1, 'Please fill this in.').max(max, `Please use ${max} characters or fewer.`),
  );

/** Text that a web address can be made from. */
export const heading = (max: number) =>
  text(max).refine((value) => slugify(value) !== '', 'Use at least one letter (a-z) or number.');

const ringgit = (max: number) => {
  const message = `Enter a whole number from 0 to ${max.toLocaleString('en-MY')}.`;
  return z.number(message).int(message).min(0, message).max(max, message);
};

const percent = () => {
  const message = 'Enter a number from 0 to 100, with at most 2 decimals.';
  return z.number(message).min(0, message).max(100, message)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, message);
};

export const benefits = z.array(z.string())
  .transform((lines) => lines.map(oneLine).filter(Boolean))
  .pipe(
    z.array(z.string().max(80, 'Please keep each benefit to 80 characters or fewer.'))
      .min(1, 'Add at least one benefit.')
      .max(6, 'Please list 6 benefits or fewer.'),
  );

export const cardInput = z.object({
  name: heading(60),
  bankSlug: z.string(),
  annualFeeRm: ringgit(100_000),
  cashbackPercent: percent(),
  hasTravelPerks: z.boolean(),
  minAnnualIncomeRm: ringgit(10_000_000),
  interestRatePercent: percent(),
  summary: text(200),
  perks: benefits,
  visible: z.boolean(),
});

export const guideInput = z.object({
  title: heading(100),
  summary: text(200),
  body: text(8_000, paragraphs),
  visible: z.boolean(),
});

export type CardInput = z.infer<typeof cardInput>;
export type GuideInput = z.infer<typeof guideInput>;

/** Lists the first problem of each field. */
export function problemsIn(error: z.ZodError): Problem[] {
  const first = new Map<string, string>();
  for (const { path, message } of error.issues) {
    const field = String(path[0] ?? '');
    if (!first.has(field)) first.set(field, message);
  }
  return [...first].map(([field, message]) => ({ field, message }));
}
