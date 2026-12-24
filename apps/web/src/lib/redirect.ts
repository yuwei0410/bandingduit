import { NextResponse } from 'next/server';

export type SignInProblem = 'cancelled' | 'expired' | 'github' | 'setup';

/** Sends the browser on. A path without a host stays right behind any hosting proxy. */
export const goTo = (location: string, status = 307) =>
  new NextResponse(null, { status, headers: { location, 'cache-control': 'no-store' } });

export const goToProblem = (problem: SignInProblem, status?: number) =>
  goTo(`/admin?problem=${problem}`, status);
