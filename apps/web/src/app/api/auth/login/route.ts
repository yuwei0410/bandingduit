import type { NextRequest, NextResponse } from 'next/server';
import { authorizeUrl, newSignIn } from '@/lib/github';
import { goTo, goToProblem } from '@/lib/redirect';
import { signInCookie, signInReady } from '@/lib/session';

export function GET(request: NextRequest): NextResponse {
  if (!signInReady().github) return goToProblem('setup');
  const signIn = newSignIn();
  const response = goTo(authorizeUrl(signIn));
  response.cookies.set(...signInCookie(request, `${signIn.state}.${signIn.verifier}`));
  return response;
}
