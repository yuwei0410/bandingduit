import { SignJWT } from 'jose';
import type { AdminConfig } from '../src/auth';

export const admin: AdminConfig = {
  sessionSecret: 'test-secret-that-is-long-enough-123',
  ownerIds: ['149868963'],
};

interface Options { secret?: string; audience?: string; expires?: string | null }

/** Signs a session the way the website does. */
export async function sessionFor(sub: string, login: string, options: Options = {}) {
  const { secret = admin.sessionSecret, audience = 'bandingduit-api', expires = '8h' } = options;
  const token = new SignJWT({ login })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub).setIssuer('bandingduit-web').setAudience(audience).setIssuedAt();
  if (expires) token.setExpirationTime(expires);
  return `Bearer ${await token.sign(new TextEncoder().encode(secret))}`;
}

export const ownerSession = () => sessionFor('149868963', 'yuwei0410');
export const demoSession = () => sessionFor('demo', 'demo');
export const strangerSession = () => sessionFor('1', 'someone-else');

/** Vouches for a visitor the way the website does. */
export const visitorPass = (sub = 'visitor-1', options: Options = {}) =>
  sessionFor(sub, '', { audience: 'bandingduit-visitor', ...options });
