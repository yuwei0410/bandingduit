import type { ReactNode } from 'react';
import type { FormState } from '@/lib/form-state';

interface Attributes {
  id: string;
  name: string;
  defaultValue: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

interface Props {
  name: string;
  label: string;
  hint?: string;
  state: FormState;
  children: (attributes: Attributes) => ReactNode;
}

/** A label, its input, and the hint and problem that belong to it. */
export function Field({ name, label, hint, state, children }: Props) {
  const problem = state.problems[name];
  const describedBy = [hint && `${name}-hint`, problem && `${name}-problem`].filter(Boolean);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {hint && <p className="hint" id={`${name}-hint`}>{hint}</p>}
      {children({
        id: name,
        name,
        defaultValue: state.values[name] ?? '',
        'aria-invalid': Boolean(problem),
        'aria-describedby': describedBy.join(' ') || undefined,
      })}
      {problem && <p className="problem" id={`${name}-problem`}>{problem}</p>}
    </div>
  );
}
