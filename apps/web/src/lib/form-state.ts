/** What a form shows after Save: what was typed, a problem per field, and one message. */
export interface FormState {
  values: Record<string, string>;
  problems: Record<string, string>;
  message: string;
}

/** What the Ask box shows. A reply without an answer means that none was found. */
export interface AskState extends FormState {
  reply?: { question: string; answer: string | null; sources: { href: string; title: string }[] };
}

export const NO_STATE: FormState = { values: {}, problems: {}, message: '' };

export const NO_ANSWER = 'The service did not answer. Check the list before saving again.';
export const NOT_CONFIRMED =
  'The service did not answer. Press Send again: your request is only saved once.';

/** What was typed, by field name. */
export function readForm(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of form) {
    // Next.js adds fields of its own, which start with "$".
    if (typeof value === 'string' && !name.startsWith('$')) values[name] = value;
  }
  return values;
}

/** Puts each problem beside its field, and one without a field above the button. */
export function withProblems(
  values: Record<string, string>,
  problems: { field: string; message: string }[],
  otherwise: string,
): FormState {
  const marked = problems.filter(({ field }) => field !== '');
  return {
    values,
    problems: Object.fromEntries(marked.map(({ field, message }) => [field, message])),
    message: problems.find(({ field }) => field === '')?.message ?? otherwise,
  };
}
