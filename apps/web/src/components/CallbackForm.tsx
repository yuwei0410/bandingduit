'use client';

import { useSearchParams } from 'next/navigation';
import { type ComponentProps, Suspense, useRef } from 'react';
import { requestCallback } from '@/app/request-callback/actions';
import { type FormState, NOT_CONFIRMED } from '@/lib/form-state';
import type { Product } from '@/lib/types';
import { Field } from './Field';
import { SendForm } from './SendForm';

/** The products of one category, under its name. */
export interface Group {
  name: string;
  products: Pick<Product, 'slug' | 'name'>[];
}
type SelectProps = ComponentProps<'select'> & { groups: Group[] };

const LABELS = { idle: 'Send', busy: 'Sending…', noAnswer: NOT_CONFIRMED };

const ProductSelect = ({ groups, ...field }: SelectProps) => (
  <select {...field}>
    <option value="">Choose a product</option>
    {groups.map(({ name, products }) => (
      <optgroup key={name} label={name}>
        {products.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
      </optgroup>
    ))}
  </select>
);

/** Starts with the product that the link named, if there is such a product. */
function LinkedProductSelect(props: SelectProps) {
  const linked = useSearchParams().get('product');
  const known = props.groups.some(({ products }) => products.some(({ slug }) => slug === linked));
  return <ProductSelect {...props} defaultValue={props.defaultValue || (known ? linked! : '')} />;
}

export function CallbackForm({ groups }: { groups: Group[] }) {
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
          <Field name="productSlug" label="Product of interest" state={state}>
            {(field) => (
              // The page is built ahead of time, before any link is known.
              <Suspense fallback={<ProductSelect {...field} groups={groups} />}>
                <LinkedProductSelect {...field} groups={groups} />
              </Suspense>
            )}
          </Field>
        </>
      )}
    </SendForm>
  );
}
