'use client';

import Link from 'next/link';
import { askQuestion } from '@/app/ask/actions';
import type { AskState } from '@/lib/form-state';
import { Field } from './Field';
import { SendForm } from './SendForm';

const LABELS = {
  idle: 'Ask', busy: 'Asking…', noAnswer: 'The service did not answer. Please try again.',
};

export function Reply({ question, answer, sources }: NonNullable<AskState['reply']>) {
  return (
    <div className="reply">
      <p className="hint">You asked: {question}</p>
      <p>
        {answer
          ?? 'I could not find that in this site\'s products and guides. Try asking in another way.'}
      </p>
      {sources.length > 0 && (
        <>
          <h2>Sources</h2>
          <ul>
            {sources.map(({ href, title }) => (
              <li key={href}><Link href={href}>{title}</Link></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function AskForm() {
  return (
    <SendForm<AskState>
      send={askQuestion}
      values={{}}
      labels={LABELS}
      after={({ reply }) => reply && <Reply {...reply} />}
    >
      {(state) => (
        <>
          {/* Tells askQuestion that this is not an old page still open in a tab. Remove in Part 3. */}
          <input type="hidden" name="products" value="yes" />
          <Field name="question" label="Your question" hint="Such as: Which cards have no annual fee?" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
        </>
      )}
    </SendForm>
  );
}
