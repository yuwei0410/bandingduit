import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  askPatiently, changeOnce, NotAllowedError, NothingSentError, SignedOutError,
} from './ask-api';
import { SESSION_COOKIE } from './session';

export { NotAllowedError, NothingSentError, SignedOutError };

export interface Viewer { role: 'OWNER' | 'DEMO' | 'NONE'; login: string | null }

async function signedIn(): Promise<RequestInit> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new SignedOutError('No session');
  return { cache: 'no-store', headers: { authorization: `Bearer ${token}` } };
}

/** Asks the API something as the person who is signed in. Answers are never stored. */
export async function adminRequest<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  return askPatiently<T>(query, variables, await signedIn());
}

/** Changes something as the person who is signed in. It is never sent twice. */
export async function adminChange<T>(
  mutation: string,
  variables: Record<string, unknown>,
): Promise<T> {
  return changeOnce<T>(mutation, variables, await signedIn());
}

/** For pages inside admin: people who may not see them are sent to its front page. */
export async function adminPageData<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  try {
    return await adminRequest<T>(query, variables);
  } catch (error) {
    if (error instanceof SignedOutError || error instanceof NotAllowedError) redirect('/admin');
    throw error;
  }
}
