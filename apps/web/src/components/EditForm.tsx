'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { type ReactNode, startTransition, useActionState } from 'react';
import { type FormState, NO_ANSWER } from '@/lib/form-state';

export type Save = (previous: FormState, form: FormData) => Promise<FormState>;

interface Props {
  save: Save;
  values: Record<string, string>;
  readOnly: boolean;
  children: (state: FormState) => ReactNode;
}

/** The parts every admin form shares: saving, messages, and keeping what was typed. */
export function EditForm({ save, values, readOnly, children }: Props) {
  const [state, run, pending] = useActionState(
    async (previous: FormState, form: FormData): Promise<FormState> => {
      try {
        return await save(previous, form);
      } catch (error) {
        unstable_rethrow(error); // a successful save moves to the list this way
        return { ...previous, problems: {}, message: NO_ANSWER };
      }
    },
    { values, problems: {}, message: '' },
  );

  return (
    <form
      className="edit"
      action={run}
      onSubmit={(event) => {
        // React empties a form after its action. Sending it ourselves keeps the typed text.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => run(form));
      }}
    >
      {readOnly && (
        <p className="message">Demo admin: you can look, but not change anything.</p>
      )}
      {/* Locked while saving: anything typed after pressing Save would not be saved. */}
      <fieldset disabled={readOnly || pending}>
        {children(state)}
        <label className="check">
          <input
            type="checkbox"
            name="visible"
            defaultChecked={'visible' in values}
            aria-describedby="visible-hint"
          />
          Show on the website
        </label>
        <p className="hint" id="visible-hint">Hidden items can still be read in the demo admin.</p>
      </fieldset>
      <div role="alert">
        {state.message && !pending && <p className="message bad">{state.message}</p>}
      </div>
      <div role="status">
        {pending && (
          <p className="message slow">Waking up the service. This can take a minute.</p>
        )}
      </div>
      <p className="row">
        {!readOnly && (
          <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        )}
        <Link href="/admin">Back to the list</Link>
      </p>
    </form>
  );
}
