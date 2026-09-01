import { NextResponse } from 'next/server';
import { createSession, createUser, SESSION_COOKIE, sessionCookieOptions, validateSignup, type UserRole } from '@/src/auth/auth';
import { importLegacyWorkflowsForFirstUser } from '@/src/storage/workflow-repository';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { name?: unknown; email?: unknown; password?: unknown; role?: unknown };
  const errors = validateSignup(body);
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });
  const user = createUser({ name: body.name as string, email: body.email as string, password: body.password as string, role: body.role as UserRole });
  if (!user) return NextResponse.json({ errors: ['An account already exists for this email address.'] }, { status: 409 });
  const importedWorkflows = importLegacyWorkflowsForFirstUser(user.id);
  const session = createSession(user.id);
  const response = NextResponse.json({ user, importedWorkflows }, { status: 201 });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return response;
}
