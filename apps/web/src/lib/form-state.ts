/** What a form shows after Save: what was typed, a problem per field, and one message. */
export interface FormState {
  values: Record<string, string>;
  problems: Record<string, string>;
  message: string;
}

export const NO_STATE: FormState = { values: {}, problems: {}, message: '' };

export const NO_ANSWER = 'The service did not answer. Check the list before saving again.';
