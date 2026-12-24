'use client';

import type { Guide } from '@/lib/types';
import { EditForm, type Save } from './EditForm';
import { Field } from './Field';

interface Props {
  save: Save;
  readOnly?: boolean;
  guide?: Guide;
  visible?: boolean;
}

export function GuideForm({ save, readOnly = false, guide, visible = true }: Props) {
  const values = {
    ...(guide && { title: guide.title, summary: guide.summary, body: guide.body }),
    ...(visible && { visible: 'on' }),
  };
  return (
    <EditForm save={save} values={values} readOnly={readOnly}>
      {(state) => (
        <>
          <Field name="title" label="Title" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="summary" label="Short description" state={state}>
            {(field) => <textarea {...field} rows={3} />}
          </Field>
          <Field
            name="body"
            label="Text"
            hint="Plain text, up to 8,000 characters. Leave an empty line between paragraphs."
            state={state}
          >
            {(field) => <textarea {...field} rows={16} />}
          </Field>
        </>
      )}
    </EditForm>
  );
}
