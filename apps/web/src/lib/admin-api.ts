import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, askOnce, askPatiently, NotAllowedError, SignedOutError } from './ask-api';
import { SESSION_COOKIE } from './session';

export { NotAllowedError, SignedOutError };

export interface Viewer { role: 'OWNER' | 'DEMO' | 'NONE'; login: string | null }

/** The API could not be reached before a change was sent, so nothing was changed. */
export class NothingSentError extends ApiError {
  override name = 'NothingSentError';
}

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

/** Sends a change exactly once, after making sure that the API is awake. */
export async function adminChange<T>(
  mutation: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const options = await signedIn();
  await askPatiently('{ viewer { role } }', {}, options).catch((error: unknown) => {
    throw new NothingSentError('API did not wake up', { cause: error });
  });
  return askOnce<T>(mutation, variables, options);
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
