import { type NextRequest, NextResponse } from 'next/server';
import { goTo } from '@/lib/redirect';
import { isSameSite, sessionCookie } from '@/lib/session';

export function POST(request: NextRequest): NextResponse {
  if (!isSameSite(request)) return new NextResponse('Refused', { status: 403 });
  const response = goTo('/admin', 303);
  response.cookies.set(...sessionCookie(request, ''));
  return response;
}
