import type { NextRequest, NextResponse } from 'next/server';
import { readAccount } from '@/lib/github';
import { goTo, goToProblem } from '@/lib/redirect';
import {
  createSession, sessionCookie, SIGN_IN_COOKIE, signInCookie, signInReady,
} from '@/lib/session';

async function finish(request: NextRequest): Promise<NextResponse> {
  if (!signInReady().github) return goToProblem('setup');

  // Without a match, this return was not started in this browser: someone may have forged the link.
  const [state, verifier] = (request.cookies.get(SIGN_IN_COOKIE)?.value ?? '').split('.');
  const answer = request.nextUrl.searchParams;
  if (!state || !verifier || answer.get('state') !== state) return goToProblem('expired');

  const code = answer.get('code');
  if (!code) return goToProblem(answer.get('error') === 'access_denied' ? 'cancelled' : 'github');

  try {
    const response = goTo('/admin');
    const session = await createSession(await readAccount(code, verifier));
    response.cookies.set(...sessionCookie(request, session));
    return response;
  } catch (error) {
    console.error('GitHub sign-in failed:', error instanceof Error ? error.message : 'unknown');
    return goToProblem('github');
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const response = await finish(request);
  response.cookies.set(...signInCookie(request, '')); // it works only once
  return response;
}
