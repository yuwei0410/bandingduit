'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { type FormState, NO_ANSWER } from '@/lib/form-state';
import { type Send, SendForm } from './SendForm';

export type Save = Send;

interface Props {
  save: Save;
  values: Record<string, string>;
  readOnly: boolean;
  /** What the button says. */
  button?: string;
  children: (state: FormState) => ReactNode;
}

/** What the product and guide forms share. */
export function EditForm({ save, values, readOnly, button = 'Save', children }: Props) {
  return (
    <>
      {readOnly && (
        <p className="message">Demo admin: you can look, but not change anything.</p>
      )}
      <SendForm
        send={save}
        values={values}
        labels={{ idle: button, busy: 'Saving…', noAnswer: NO_ANSWER }}
        readOnly={readOnly}
        extra={<Link href="/admin">Back to the list</Link>}
      >
        {(state) => (
          <>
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
            <p className="hint" id="visible-hint">
              Hidden items can still be read in the demo admin.
            </p>
          </>
        )}
      </SendForm>
    </>
  );
}
