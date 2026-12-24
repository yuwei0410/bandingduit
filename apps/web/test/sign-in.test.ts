import { createHash } from 'node:crypto';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import { NextRequest, type NextResponse } from 'next/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { GET as callback } from '../src/app/api/auth/callback/route';
import { POST as demo } from '../src/app/api/auth/demo/route';
import { GET as login } from '../src/app/api/auth/login/route';
import { POST as logout } from '../src/app/api/auth/logout/route';
import { createSession, signInReady } from '../src/lib/session';

const SITE = 'https://site.test';
const SECRET = 'test-secret-that-is-long-enough-123';
const github = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', github);
  vi.stubEnv('SESSION_SECRET', SECRET);
  vi.stubEnv('GITHUB_CLIENT_ID', 'client-id');
  vi.stubEnv('GITHUB_CLIENT_SECRET', 'client-secret');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  github.mockReset();
});

const read = (token: string) =>
  jwtVerify(token, new TextEncoder().encode(SECRET), {
    issuer: 'bandingduit-web', audience: 'bandingduit-api', requiredClaims: ['exp'],
  });
const goesTo = (response: Response) => response.headers.get('location');
const post = (path: string, origin?: string) =>
  new NextRequest(`${SITE}${path}`, {
    method: 'POST', headers: { host: 'site.test', ...(origin && { origin }) },
  });

/** Starts a sign-in and returns what the browser would hold. */
async function start() {
  const response: NextResponse = login(new NextRequest(`${SITE}/api/auth/login`));
  const url = new URL(goesTo(response)!);
  return { response, url, state: url.searchParams.get('state')!, cookie: response.cookies.get('signin')! };
}
const comeBack = (query: string, cookie?: string) =>
  callback(new NextRequest(`${SITE}/api/auth/callback?${query}`, {
    headers: cookie ? { cookie: `signin=${cookie}` } : {},
  }));
const githubAnswers = (token: unknown, user: unknown, status = 200) =>
  github.mockImplementation(async (url) =>
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the code only passes text
    Response.json(String(url).includes('access_token') ? token : user, { status }));

test('a session is signed, limited to 8 hours and names the account', async () => {
  const token = await createSession({ id: '7', login: 'someone' });
  const { payload } = await read(token);
  expect(decodeProtectedHeader(token).alg).toBe('HS256');
  expect(payload).toMatchObject({ sub: '7', login: 'someone' });
  expect(payload.exp! - payload.iat!).toBe(8 * 60 * 60);
});

test('sign-in is only offered when its settings exist', () => {
  expect(signInReady()).toEqual({ github: true, demo: true });
  vi.stubEnv('GITHUB_CLIENT_SECRET', '');
  expect(signInReady()).toEqual({ github: false, demo: true });
  vi.stubEnv('SESSION_SECRET', 'short');
  expect(signInReady()).toEqual({ github: false, demo: false });
});

test('login sends the visitor to GitHub, asking for nothing private', async () => {
  const { url, state, cookie } = await start();
  expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
  const verifier = cookie.value.split('.')[1];
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: 'client-id', state, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  expect(state.length).toBeGreaterThanOrEqual(32);
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600 });
  expect((await start()).state).not.toBe(state);
});

test('coming back from GitHub signs the visitor in', async () => {
  githubAnswers({ access_token: 'github-token' }, { id: 149868963, login: 'yuwei0410' });
  const { state, cookie } = await start();
  const response = await comeBack(`code=abc&state=${state}`, cookie.value);

  expect(goesTo(response)).toBe('/admin');
  const session = response.cookies.get('session')!;
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
  expect((await read(session.value)).payload).toMatchObject({ sub: '149868963', login: 'yuwei0410' });
  expect(response.cookies.get('signin')).toMatchObject({ value: '', maxAge: 0 });
  expect(JSON.stringify([...response.headers])).not.toContain('github-token');

  const sent = JSON.parse(github.mock.calls[0][1]!.body as string);
  expect(sent).toMatchObject({ code: 'abc', code_verifier: cookie.value.split('.')[1] });
});

test('a forged or stale return is refused without contacting GitHub', async () => {
  const { state, cookie } = await start();
  for (const response of [
    await comeBack('code=abc&state=other', cookie.value),
    await comeBack('code=abc', cookie.value),
    await comeBack(`code=abc&state=${state}`),
    await comeBack('code=abc&state='),
    await comeBack('code=abc&state=', '.verifier'),
  ]) {
    expect(goesTo(response)).toBe('/admin?problem=expired');
    expect(response.cookies.get('session')).toBeUndefined();
  }
  expect(github).not.toHaveBeenCalled();
});

test('cancelling on GitHub is explained', async () => {
  const { state, cookie } = await start();
  const response = await comeBack(`error=access_denied&state=${state}`, cookie.value);
  expect(goesTo(response)).toBe('/admin?problem=cancelled');
});

test.each<[string, () => void]>([
  ['GitHub refuses the code', () => githubAnswers({ error: 'bad_verification_code' }, {})],
  ['GitHub is down', () => githubAnswers({}, {}, 502)],
  ['the network fails', () => github.mockRejectedValue(new Error('offline'))],
  ['the account is unreadable', () => githubAnswers({ access_token: 't' }, { message: 'no' })],
])('no session when %s', async (_name, prepare) => {
  prepare();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { state, cookie } = await start();
  const response = await comeBack(`code=abc&state=${state}`, cookie.value);
  expect(goesTo(response)).toBe('/admin?problem=github');
  expect(response.cookies.get('session')).toBeUndefined();
  expect(JSON.stringify(log.mock.calls)).not.toContain('client-secret');
  log.mockRestore();
});

test('missing settings are explained', async () => {
  vi.stubEnv('SESSION_SECRET', '');
  expect(goesTo(login(new NextRequest(`${SITE}/api/auth/login`)))).toBe('/admin?problem=setup');
  expect(goesTo(await comeBack('code=a&state=b', 'b.c'))).toBe('/admin?problem=setup');
  expect(goesTo(await demo(post('/api/auth/demo', SITE)))).toBe('/admin?problem=setup');
});

test('the demo gets a demo session and signing out removes it', async () => {
  const response = await demo(post('/api/auth/demo', SITE));
  expect([response.status, goesTo(response)]).toEqual([303, '/admin']);
  expect((await read(response.cookies.get('session')!.value)).payload.sub).toBe('demo');

  const out = logout(post('/api/auth/logout', SITE));
  expect([out.status, goesTo(out)]).toEqual([303, '/admin']);
  expect(out.cookies.get('session')).toMatchObject({ value: '', maxAge: 0 });
});

test('another website cannot sign a visitor in or out', async () => {
  for (const origin of ['https://evil.test', 'null', undefined]) {
    for (const response of [await demo(post('/api/auth/demo', origin)),
      logout(post('/api/auth/logout', origin))]) {
      expect(response.status).toBe(403);
      expect(response.headers.get('set-cookie')).toBeNull();
    }
  }
});
