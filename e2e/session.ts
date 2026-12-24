import type { BrowserContext } from '@playwright/test';
import { SignJWT } from 'jose';

// The same made-up secret as in docker-compose.yml. The live site has its own.
const LOCAL_SECRET = 'for-this-computer-only-never-used-online';
const site = process.env.BASE_URL ?? 'http://localhost:3000';
export const isLocal = ['localhost', '127.0.0.1'].includes(new URL(site).hostname);

export async function signIn(context: BrowserContext, id: string, login: string) {
  const value = await new SignJWT({ login })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id).setIssuer('bandingduit-web').setAudience('bandingduit-api')
    .setIssuedAt().setExpirationTime('10m')
    .sign(new TextEncoder().encode(LOCAL_SECRET));
  await context.addCookies([{ name: 'session', value, url: site, httpOnly: true, sameSite: 'Lax' }]);
}
