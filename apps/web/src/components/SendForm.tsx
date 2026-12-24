'use client';

import { unstable_rethrow } from 'next/navigation';
import { type ReactNode, startTransition, useActionState } from 'react';
import type { FormState } from '@/lib/form-state';

export type Send<S extends FormState = FormState> = (previous: S, form: FormData) => Promise<S>;

interface Props<S extends FormState> {
  send: Send<S>;
  values: Record<string, string>;
  /** The button's text, and the message when the website itself gives no answer. */
  labels: { idle: string; busy: string; noAnswer: string };
  readOnly?: boolean;
  /** Shown beside the button. */
  extra?: ReactNode;
  /** Shown below the button once there is a result, and read out by screen readers. */
  after?: (state: S) => ReactNode;
  children: (state: S) => ReactNode;
}

/** The parts every form shares: sending, messages, and keeping what was typed. */
export function SendForm<S extends FormState = FormState>(
  { send, values, labels, readOnly = false, extra, after, children }: Props<S>,
) {
  const [state, run, pending] = useActionState<S, FormData>(
    async (previous, form) => {
      try {
        return await send(previous, form);
      } catch (error) {
        unstable_rethrow(error); // success moves to another page this way
        return { ...(previous as S), problems: {}, message: labels.noAnswer };
      }
    },
    { values, problems: {}, message: '' } as Awaited<S>,
  );

  return (
    <form
      className="edit"
      noValidate // the API explains mistakes, beside each field
      action={run}
      onSubmit={(event) => {
        // React empties a form after its action. Sending it ourselves keeps the typed text.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => run(form));
      }}
    >
      {/* Locked while sending: anything typed after pressing the button would be lost. */}
      <fieldset disabled={readOnly || pending}>{children(state)}</fieldset>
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
          <button type="submit" disabled={pending}>{pending ? labels.busy : labels.idle}</button>
        )}
        {extra}
      </p>
      {after && (
        <div role="status">{!pending && !state.message && after(state)}</div>
      )}
    </form>
  );
}
