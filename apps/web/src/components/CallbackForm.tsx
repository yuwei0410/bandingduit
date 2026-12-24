'use client';

import { useSearchParams } from 'next/navigation';
import { type ComponentProps, Suspense, useRef } from 'react';
import { requestCallback } from '@/app/request-callback/actions';
import { type FormState, NOT_CONFIRMED } from '@/lib/form-state';
import type { Card } from '@/lib/types';
import { Field } from './Field';
import { SendForm } from './SendForm';

type Choice = Pick<Card, 'slug' | 'name'>;
type SelectProps = ComponentProps<'select'> & { cards: Choice[] };

const LABELS = { idle: 'Send', busy: 'Sending…', noAnswer: NOT_CONFIRMED };

const CardSelect = ({ cards, ...field }: SelectProps) => (
  <select {...field}>
    <option value="">Choose a card</option>
    {cards.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
  </select>
);

/** Starts with the card that the link named, if there is such a card. */
function LinkedCardSelect(props: SelectProps) {
  const linked = useSearchParams().get('card');
  const known = props.cards.some(({ slug }) => slug === linked);
  return <CardSelect {...props} defaultValue={props.defaultValue || (known ? linked! : '')} />;
}

export function CallbackForm({ cards }: { cards: Choice[] }) {
  // Stays the same until the page is left, so that pressing Send again cannot save twice.
  const id = useRef<string>(undefined);
  const attempts = useRef(0); // tells the API which copy is the newest
  const send = (previous: FormState, form: FormData) => {
    form.set('id', (id.current ??= crypto.randomUUID()));
    form.set('attempt', String(++attempts.current));
    return requestCallback(previous, form);
  };

  return (
    <SendForm send={send} values={{}} labels={LABELS}>
      {(state) => (
        <>
          <Field name="name" label="Name" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="phone" label="Mobile number" hint="Such as 012-345 6789" state={state}>
            {(field) => <input {...field} type="tel" autoComplete="off" />}
          </Field>
          <Field name="email" label="Email" hint="Such as name@example.com" state={state}>
            {(field) => <input {...field} type="email" autoComplete="off" />}
          </Field>
          <Field name="cardSlug" label="Card of interest" state={state}>
            {(field) => (
              // The page is built ahead of time, before any link is known.
              <Suspense fallback={<CardSelect {...field} cards={cards} />}>
                <LinkedCardSelect {...field} cards={cards} />
              </Suspense>
            )}
          </Field>
        </>
      )}
    </SendForm>
  );
}
