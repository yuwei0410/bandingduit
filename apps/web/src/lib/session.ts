import { jwtVerify, SignJWT } from 'jose';
import type { NextRequest } from 'next/server';

export const SESSION_COOKIE = 'session';
const SESSION_SECONDS = 8 * 60 * 60;
const MIN_SECRET_LENGTH = 32; // the API asks for the same

const secret = () => process.env.SESSION_SECRET ?? '';

/** Which ways of signing in have the settings they need. */
export function signInReady(): { github: boolean; demo: boolean } {
  const demo = secret().length >= MIN_SECRET_LENGTH;
  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = process.env;
  return { demo, github: demo && Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET) };
}

/** Signs a note saying who this is. The API checks it and decides what they may do. */
export function createSession({ id, login }: { id: string; login: string }): Promise<string> {
  return new SignJWT({ login })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id)
    .setIssuer('bandingduit-web')
    .setAudience('bandingduit-api')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(new TextEncoder().encode(secret()));
}

/** True when this website signed the session and it has not ended. The API still decides alone. */
export async function isCurrent(token: string): Promise<boolean> {
  return jwtVerify(token, new TextEncoder().encode(secret()), { requiredClaims: ['exp'] })
    .then(() => true, () => false);
}

/** Browser code cannot read these cookies, and other websites cannot send them along with a form. */
const cookieOptions = (request: NextRequest, path: string, maxAge: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: request.nextUrl.protocol === 'https:',
  path,
  maxAge,
});

export const sessionCookie = (request: NextRequest, token: string) =>
  [SESSION_COOKIE, token, cookieOptions(request, '/', token ? SESSION_SECONDS : 0)] as const;

export const SIGN_IN_COOKIE = 'signin';

/** Remembers the start of a GitHub sign-in for the 10 minutes in which GitHub accepts its code. */
export const signInCookie = (request: NextRequest, value: string) =>
  [SIGN_IN_COOKIE, value, cookieOptions(request, '/api/auth', value ? 600 : 0)] as const;

/** True when a form was sent from this website and not from another one. */
export function isSameSite(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  return URL.canParse(origin ?? '') && new URL(origin!).host === request.headers.get('host');
}
