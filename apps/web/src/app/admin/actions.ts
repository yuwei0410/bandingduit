'use server';

import { categoryBySlug } from '@bandingduit/catalogue';
import { revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  adminChange, NotAllowedError, NothingSentError, SignedOutError,
} from '@/lib/admin-api';
import { type FormState, NO_ANSWER, readForm, withProblems } from '@/lib/form-state';

const MAX_INPUT_BYTES = 31_000; // the API refuses requests over 32,000

interface SaveResult {
  result: { slug: string | null; problems: { field: string; message: string }[] };
}

/** A change that answers with what was saved, or why not. Takes each argument's GraphQL type. */
function mutation(name: string, types: Record<string, string>): string {
  const names = Object.keys(types);
  return `mutation (${names.map((arg) => `$${arg}: ${types[arg]}`).join(', ')}) {
    result: ${name}(${names.map((arg) => `${arg}: $${arg}`).join(', ')}) {
      slug problems { field message } } }`;
}

function explain(error: unknown, button: string): string {
  if (error instanceof SignedOutError) {
    return `Your session has ended. Sign in again in a new tab, then press ${button}.`;
  }
  if (error instanceof NotAllowedError) return 'This account may not change anything.';
  if (error instanceof NothingSentError) {
    return 'The service did not answer, so nothing was saved. Please try again.';
  }
  return NO_ANSWER;
}

async function save(
  tag: 'guides' | 'products',
  query: string,
  variables: { category?: string; slug?: string; input: { visible: boolean } },
  values: Record<string, string>,
  button = 'Save',
): Promise<FormState> {
  if (Buffer.byteLength(JSON.stringify(variables)) > MAX_INPUT_BYTES) {
    return { values, problems: {}, message: 'This is too much text to save. Please shorten it.' };
  }

  let result: SaveResult['result'];
  try {
    ({ result } = await adminChange<SaveResult>(query, variables));
  } catch (error) {
    console.error('Saving failed:', error instanceof Error ? error.message : 'unknown');
    return { values, problems: {}, message: explain(error, button) };
  }

  if (result.slug === null) {
    return withProblems(
      values, result.problems, 'Nothing was saved yet. Please fix the marked fields.',
    );
  }
  // Visitors keep seeing the last good page until the new one is ready.
  revalidateTag(tag, 'max');
  // But the page of something hidden must be gone for the very next visitor.
  if (!variables.input.visible) revalidateTag(`${tag}:${result.slug}`, { expire: 0 });
  redirect(`/admin?saved=${result.slug}`);
}

/** Creates a product of the category when there is no slug, and otherwise changes that one. */
export async function saveProduct(
  category: string,
  slug: string | null,
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const values = readForm(form);
  const text = (name: string) => values[name] ?? '';
  const known = categoryBySlug(category);
  const input = {
    provider: text('provider'),
    name: text('name'),
    summary: text('summary'),
    benefits: text('benefits').split(/\r?\n/),
    // Exactly as typed: the API reads figures, and explains what it cannot read.
    details: Object.fromEntries((known?.details ?? []).map(({ key }) => [key, text(key)])),
    sourceName: text('sourceName'),
    sourceUrl: text('sourceUrl'),
    asOf: text('asOf'),
    visible: 'visible' in values,
  };
  return slug === null
    ? save('products',
      mutation('createProduct', { category: 'String!', input: 'ProductInput!' }),
      { category, input }, values, `Add ${known?.one}`)
    : save('products',
      mutation('updateProduct', { slug: 'String!', input: 'ProductInput!' }),
      { slug, input }, values);
}

export async function saveGuide(
  slug: string | null,
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  const values = readForm(form);
  const text = (name: string) => values[name] ?? '';
  const input = {
    title: text('title'),
    summary: text('summary'),
    body: text('body'),
    visible: 'visible' in values,
  };
  return slug === null
    ? save('guides', mutation('createGuide', { input: 'GuideInput!' }), { input }, values)
    : save('guides',
      mutation('updateGuide', { slug: 'String!', input: 'GuideInput!' }), { slug, input }, values);
}
