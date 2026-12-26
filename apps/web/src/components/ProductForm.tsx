'use client';

import { categoryBySlug, type Detail, typed } from '@bandingduit/catalogue';
import type { FormState } from '@/lib/form-state';
import type { Product } from '@/lib/types';
import { EditForm, type Save } from './EditForm';
import { Field } from './Field';

interface Props {
  save: Save;
  category: string;
  readOnly?: boolean;
  product?: Product;
  visible?: boolean;
  /** The date a new product starts with. */
  today?: string;
}

const UNIT: Partial<Record<Detail['kind'], string>> = {
  money: ' (RM)', rate: ' (%)', months: ' (months)',
};
const YES_NO = [['yes', 'Yes'], ['no', 'No']];

function DetailField({ detail, state }: { detail: Detail; state: FormState }) {
  const { key, kind, label } = detail;
  // What can be picked from, as value and text. Every other detail is typed.
  const picks = kind === 'yesNo' ? YES_NO : detail.options?.map((option) => [option, option]);
  return (
    <Field
      name={key}
      label={label + (UNIT[kind] ?? '')}
      hint={[detail.hint, 'Leave empty if not known'].filter(Boolean).join('. ')}
      state={state}
    >
      {(field) => picks ? (
        // A tick box could not say "not known".
        <select {...field}>
          <option value="">Not known</option>
          {picks.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      ) : (
        <input {...field} inputMode={kind === 'text' ? 'text' : 'decimal'} autoComplete="off" />
      )}
    </Field>
  );
}

export function ProductForm(
  { save, category: slug, readOnly = false, product, visible = true, today = '' }: Props,
) {
  // Looked up here, because a category holds functions, which a server page cannot pass on.
  const category = categoryBySlug(slug)!;
  const values: Record<string, string> = {
    ...(product
      ? {
        name: product.name,
        provider: product.provider,
        summary: product.summary,
        benefits: product.benefits.join('\n'),
        ...Object.fromEntries(category.details.map(
          (detail) => [detail.key, typed(detail, product.details[detail.key] ?? null)])),
        sourceName: product.sourceName,
        sourceUrl: product.sourceUrl,
        asOf: product.asOf,
      }
      : { asOf: today }),
    ...(visible && { visible: 'on' }),
  };
  return (
    <EditForm
      save={save}
      values={values}
      readOnly={readOnly}
      button={product ? undefined : `Add ${category.one}`}
    >
      {(state) => (
        <>
          <Field name="name" label="Product name" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="provider" label="Provider" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="summary" label="Short description" state={state}>
            {(field) => <textarea {...field} rows={3} />}
          </Field>
          <Field name="benefits" label="Benefits" hint="One per line, up to 6" state={state}>
            {(field) => <textarea {...field} rows={6} />}
          </Field>
          {category.details.map((detail) => (
            <DetailField key={detail.key} detail={detail} state={state} />
          ))}
          <Field name="sourceName" label="Source name" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="sourceUrl" label="Source link" state={state}>
            {(field) => <input {...field} inputMode="url" autoComplete="off" />}
          </Field>
          <Field name="asOf" label="Figures collected on" state={state}>
            {(field) => <input {...field} type="date" />}
          </Field>
        </>
      )}
    </EditForm>
  );
}
