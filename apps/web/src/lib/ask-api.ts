const TIMEOUT_MS = 90_000; // free hosting can take a minute to wake up
// Render can answer 502 for a while when it wakes the API: 42 seconds of pauses in all.
const RETRY_PAUSES_MS = [2_000, 4_000, 8_000, 12_000, 16_000];
// A visitor who sends something waits longer. On 24 December 2026 Render refused for more than 45 seconds.
const CHANGE_PAUSES_MS = [...RETRY_PAUSES_MS, 16_000, 16_000];

export class ApiError extends Error {
  override name = 'ApiError';
}
/** The API does not know who is asking. */
export class SignedOutError extends ApiError {
  override name = 'SignedOutError';
}
/** The API knows who is asking, and they may not do this. */
export class NotAllowedError extends ApiError {
  override name = 'NotAllowedError';
}
/** The API could not be reached before a change was sent, so nothing was changed. */
export class NothingSentError extends ApiError {
  override name = 'NothingSentError';
}

interface Answer<T> {
  data?: T | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

function toError({ errors }: Answer<unknown>): ApiError {
  const { message = 'API sent no data', extensions } = errors?.[0] ?? {};
  if (extensions?.code === 'UNAUTHENTICATED') return new SignedOutError(message);
  if (extensions?.code === 'FORBIDDEN') return new NotAllowedError(message);
  return new ApiError(message);
}

function apiUrl(): string {
  const url = process.env.API_URL;
  if (!url) throw new ApiError('API_URL is not set');
  return url;
}

/** Asks the API one time. It throws on any failure and never returns partial data. */
export async function askOnce<T>(
  query: string,
  variables: Record<string, unknown>,
  options: RequestInit,
): Promise<T> {
  const response = await fetch(apiUrl(), {
    ...options,
    method: 'POST',
    headers: { 'content-type': 'application/json', ...options.headers },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new ApiError(`API answered ${response.status}`);
  const answer = (await response.json()) as Answer<T>;
  if (answer.errors?.length || !answer.data) throw toError(answer);
  return answer.data;
}

/** Asks again while the API wakes up. Only for questions: a change could be made twice. */
export async function askPatiently<T>(
  query: string,
  variables: Record<string, unknown>,
  options: RequestInit,
  pauses = RETRY_PAUSES_MS,
): Promise<T> {
  apiUrl(); // waiting does not help when this setting is missing
  let lastError: unknown;
  for (const pause of [0, ...pauses]) {
    if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
    try {
      return await askOnce<T>(query, variables, options);
    } catch (error) {
      if (error instanceof SignedOutError || error instanceof NotAllowedError) throw error;
      lastError = error;
    }
  }
  throw new ApiError('Could not reach the API', { cause: lastError });
}

/** Sends a change exactly once, after making sure that the API is awake. */
export async function changeOnce<T>(
  mutation: string,
  variables: Record<string, unknown>,
  options: RequestInit,
): Promise<T> {
  await askPatiently('{ viewer { role } }', {}, options, CHANGE_PAUSES_MS)
    .catch((error: unknown) => {
      throw new NothingSentError('API did not wake up', { cause: error });
    });
  return askOnce<T>(mutation, variables, options);
}
