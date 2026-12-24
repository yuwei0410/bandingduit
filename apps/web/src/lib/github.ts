import { createHash, randomBytes } from 'node:crypto';

const TIMEOUT_MS = 10_000;

/** Two secrets for one sign-in: `state` proves who started it, `verifier` who may finish it. */
export const newSignIn = () => ({
  state: randomBytes(32).toString('base64url'),
  verifier: randomBytes(32).toString('base64url'),
});

/** The GitHub page that asks for permission. Without a scope it shares only the public profile. */
export function authorizeUrl({ state, verifier }: { state: string; verifier: string }): string {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID ?? '',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

async function ask(what: string, url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for the ${what}`);
  return (await response.json()) as Record<string, unknown>;
}

/** Swaps GitHub's one-time code for the account behind it. GitHub's token is then forgotten. */
export async function readAccount(
  code: string,
  verifier: string,
): Promise<{ id: string; login: string }> {
  const { access_token: token } = await ask(
    'sign-in code',
    'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        code_verifier: verifier,
      }),
    },
  );
  if (typeof token !== 'string') throw new Error('GitHub refused the sign-in code');

  const { id, login } = await ask('account', 'https://api.github.com/user', {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'bandingduit-web',
    },
  });
  if (!Number.isSafeInteger(id) || typeof login !== 'string') {
    throw new Error('GitHub sent no account');
  }
  return { id: String(id), login };
}
