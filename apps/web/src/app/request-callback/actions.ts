'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { changeOnce, NothingSentError, SignedOutError } from '@/lib/ask-api';
import { type FormState, NOT_CONFIRMED, readForm, withProblems } from '@/lib/form-state';
import { passForRequest } from '@/lib/visitor';

const LONGEST_VALUE = 1_000; // longer than any limit of the API, which explains those itself
const UNAVAILABLE = 'The form is not available right now. The rest of the website works.';

const MUTATION = `mutation ($input: CallbackInput!) {
  result: requestCallback(input: $input) { saved problems { field message } } }`;

interface Result {
  result: { saved: boolean; problems: { field: string; message: string }[] };
}

function explain(error: unknown): string {
  // The API refused the pass: its secret is missing or not the same as here.
  if (error instanceof SignedOutError) return UNAVAILABLE;
  if (error instanceof NothingSentError) {
    return 'The service did not answer, so nothing was sent. Please try again.';
  }
  return NOT_CONFIRMED;
}

/** Sends the callback form to the API. What was typed must never be logged here. */
export async function requestCallback(_previous: FormState, form: FormData): Promise<FormState> {
  const values = readForm(form);
  const text = (name: string) => (values[name] ?? '').slice(0, LONGEST_VALUE);
  const failed = (message: string) => ({ values, problems: {}, message });

  let pass: string;
  try {
    pass = await passForRequest(await headers());
  } catch (error) {
    console.error('The callback form is off:', (error as Error).message);
    return failed(UNAVAILABLE);
  }

  // A page of the old website still open in a tab names its card in `cardSlug`. Remove in Part 3.
  const choice = 'cardSlug' in values && !('productSlug' in values)
    ? { cardSlug: text('cardSlug') }
    : { productSlug: text('productSlug') };

  let result: Result['result'];
  try {
    ({ result } = await changeOnce<Result>(
      MUTATION,
      {
        input: {
          id: text('id') || randomUUID(),
          attempt: Number(text('attempt')) || 1,
          name: text('name'),
          phone: text('phone'),
          email: text('email'),
          ...choice,
        },
      },
      { cache: 'no-store', headers: { authorization: `Bearer ${pass}` } },
    ));
  } catch (error) {
    console.error('Sending a callback request failed:', (error as Error).message);
    return failed(explain(error));
  }

  if (!result.saved) {
    // Not "nothing was sent": an earlier press may have been saved.
    return withProblems(
      values, result.problems, 'Please fix the marked fields and press Send again.',
    );
  }
  redirect('/request-callback/thanks');
}
