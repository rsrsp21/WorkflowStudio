import { NextResponse } from 'next/server';
import { authenticateUser, createSession, SESSION_COOKIE, sessionCookieOptions } from '@/src/auth/auth';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { email?: unknown; password?: unknown };
  if (typeof body.email !== 'string' || typeof body.password !== 'string') return NextResponse.json({ errors: ['Email and password are required.'] }, { status: 400 });
  const user = authenticateUser(body.email, body.password);
  if (!user) return NextResponse.json({ errors: ['Email or password is incorrect.'] }, { status: 401 });
  const session = createSession(user.id);
  const response = NextResponse.json({ user });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return response;
}
