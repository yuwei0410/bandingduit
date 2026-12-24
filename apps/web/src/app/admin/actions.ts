'use server';

import { revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  adminChange, NotAllowedError, NothingSentError, SignedOutError,
} from '@/lib/admin-api';
import { type FormState, NO_ANSWER } from '@/lib/form-state';

const MAX_INPUT_BYTES = 31_000; // the API refuses requests over 32,000

interface SaveResult {
  result: { slug: string | null; problems: { field: string; message: string }[] };
}

/** Reads "1,200" as 1200. Anything else becomes -1, which the API refuses with an explanation. */
const toNumber = (text: string) =>
  /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(text.trim()) ? Number(text.replaceAll(',', '')) : -1;

const mutation = (name: string, type: string, withSlug: boolean) =>
  withSlug
    ? `mutation ($slug: String!, $input: ${type}!) {
        result: ${name}(slug: $slug, input: $input) { slug problems { field message } } }`
    : `mutation ($input: ${type}!) {
        result: ${name}(input: $input) { slug problems { field message } } }`;

function explain(error: unknown): string {
  if (error instanceof SignedOutError) {
    return 'Your session has ended. Sign in again in a new tab, then press Save.';
  }
  if (error instanceof NotAllowedError) return 'This account may not change anything.';
  if (error instanceof NothingSentError) {
    return 'The service did not answer, so nothing was saved. Please try again.';
  }
  return NO_ANSWER;
}

async function save(
  tag: 'cards' | 'guides',
  query: string,
  slug: string | null,
  values: Record<string, string>,
  input: Record<string, unknown>,
): Promise<FormState> {
  const variables = { slug, input };
  if (Buffer.byteLength(JSON.stringify(variables)) > MAX_INPUT_BYTES) {
    return { values, problems: {}, message: 'This is too much text to save. Please shorten it.' };
  }

  let result: SaveResult['result'];
  try {
    ({ result } = await adminChange<SaveResult>(query, variables));
  } catch (error) {
    console.error('Saving failed:', error instanceof Error ? error.message : 'unknown');
    return { values, problems: {}, message: explain(error) };
  }

  if (result.slug === null) {
    const general = result.problems.find(({ field }) => field === '');
    const marked = result.problems.filter(({ field }) => field !== '');
    return {
      values,
      problems: Object.fromEntries(marked.map(({ field, message }) => [field, message])),
      message: general?.message ?? 'Nothing was saved yet. Please fix the marked fields.',
    };
  }
  // Visitors keep seeing the last good page until the new one is ready.
  revalidateTag(tag, 'max');
  // But the page of something hidden must be gone for the very next visitor.
  if (!input.visible) revalidateTag(`${tag}:${result.slug}`, { expire: 0 });
  redirect(`/admin?saved=${result.slug}`);
}

function readForm(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of form) {
    // Next.js adds fields of its own, which start with "$".
    if (typeof value === 'string' && !name.startsWith('$')) values[name] = value;
  }
  return values;
}

export async function saveCard(
  slug: string | null,
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const values = readForm(form);
  const text = (name: string) => values[name] ?? '';
  return save(
    'cards',
    mutation(slug === null ? 'createCard' : 'updateCard', 'CardInput', slug !== null),
    slug,
    values,
    {
      name: text('name'),
      bankSlug: text('bankSlug'),
      annualFeeRm: toNumber(text('annualFeeRm')),
      cashbackPercent: toNumber(text('cashbackPercent')),
      hasTravelPerks: 'hasTravelPerks' in values,
      minAnnualIncomeRm: toNumber(text('minAnnualIncomeRm')),
      interestRatePercent: toNumber(text('interestRatePercent')),
      summary: text('summary'),
      perks: text('perks').split(/\r?\n/),
      visible: 'visible' in values,
    },
  );
}

export async function saveGuide(
  slug: string | null,
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const values = readForm(form);
  const text = (name: string) => values[name] ?? '';
  return save(
    'guides',
    mutation(slug === null ? 'createGuide' : 'updateGuide', 'GuideInput', slug !== null),
    slug,
    values,
    {
      title: text('title'),
      summary: text('summary'),
      body: text('body'),
      visible: 'visible' in values,
    },
  );
}
