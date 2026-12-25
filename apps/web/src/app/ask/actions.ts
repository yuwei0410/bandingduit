'use server';

import { categoryBySlug } from '@bandingduit/catalogue';
import { headers } from 'next/headers';
import { changeOnce, NothingSentError, SignedOutError } from '@/lib/ask-api';
import { type AskState, readForm, withProblems } from '@/lib/form-state';
import { freeAiAllowed } from '@/lib/region';
import { passForRequest } from '@/lib/visitor';

const LONGEST_VALUE = 1_000; // longer than the limit of the API, which explains that itself
const NOT_HERE = 'The Ask box is not available in your country, because of the AI provider\'s rules. '
  + 'The rest of the website works.';
const UNAVAILABLE = 'The Ask box is not available right now. The rest of the website works.';
const WAKING = 'The Ask box is still waking up. Please press Ask again in a minute.';
const NO_ANSWER = 'The service did not answer. Please try again.';
const OUT_OF_DATE = 'This page is out of date. Please reload it, then ask again.';

const MUTATION = `mutation ($question: String!) { result: ask(question: $question, products: true) {
  status answer sources { kind category slug title } problems { field message } } }`;

interface Source { kind: string; category: string | null; slug: string | null; title: string }
interface Result {
  result: {
    status: 'ANSWERED' | 'UNKNOWN' | 'REFUSED' | 'WAKING' | 'UNAVAILABLE';
    answer: string | null;
    sources: Source[];
    problems: { field: string; message: string }[];
  };
}

function explain(error: unknown): string {
  // The API refused the pass: its secret is missing or not the same as here.
  if (error instanceof SignedOutError) return UNAVAILABLE;
  return error instanceof NothingSentError ? WAKING : NO_ANSWER;
}

/** The page a source is about. None, when this website has no page for it. */
function linkTo({ kind, category, slug, title }: Source): { href: string; title: string }[] {
  if (kind === 'GUIDE') return [{ href: `/guides/${slug}`, title }];
  const known = categoryBySlug(category ?? '');
  if (known && kind === 'PRODUCT_LIST') return [{ href: `/${known.slug}`, title }];
  if (known && kind === 'PRODUCT' && slug) return [{ href: `/${known.slug}/${slug}`, title }];
  return []; // such as a kind or category that a newer API knows and this website does not
}

/** Sends a question to the API. What was typed must never be logged here. */
export async function askQuestion(_previous: AskState, form: FormData): Promise<AskState> {
  const values = readForm(form);
  const question = (values.question ?? '').slice(0, LONGEST_VALUE);
  const failed = (message: string): AskState => ({ values, problems: {}, message });

  // A page of the old website still open in a tab would show an answer about real cards under its
  // old "all made up" notice. Only this website's form has the field. Remove in Part 3.
  if (!('products' in values)) return failed(OUT_OF_DATE);

  const visitor = await headers();
  if (!freeAiAllowed(visitor.get('x-vercel-ip-country'))) return failed(NOT_HERE);

  let pass: string;
  try {
    pass = await passForRequest(visitor);
  } catch (error) {
    console.error('The Ask box is off:', (error as Error).message);
    return failed(UNAVAILABLE);
  }

  let result: Result['result'];
  try {
    ({ result } = await changeOnce<Result>(
      MUTATION,
      { question },
      { cache: 'no-store', headers: { authorization: `Bearer ${pass}` } },
    ));
  } catch (error) {
    console.error('Asking a question failed:', (error as Error).message);
    return failed(explain(error));
  }

  switch (result.status) {
    case 'REFUSED':
      return withProblems(
        values, result.problems, 'Please change the question and press Ask again.',
      );
    case 'WAKING': return failed(WAKING);
    case 'UNAVAILABLE': return failed(UNAVAILABLE);
    default: {
      const sources = result.sources.flatMap(linkTo);
      // Never show an answer that cannot say where it came from.
      const answer = sources.length ? result.answer : null;
      return { ...failed(''), reply: { question, answer, sources: answer === null ? [] : sources } };
    }
  }
}
