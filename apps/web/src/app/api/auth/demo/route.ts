import { type NextRequest, NextResponse } from 'next/server';
import { goTo, goToProblem } from '@/lib/redirect';
import { createSession, isSameSite, sessionCookie, signInReady } from '@/lib/session';

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameSite(request)) return new NextResponse('Refused', { status: 403 });
  if (!signInReady().demo) return goToProblem('setup', 303);
  const response = goTo('/admin', 303);
  response.cookies.set(...sessionCookie(request, await createSession({ id: 'demo', login: 'demo' })));
  return response;
}
