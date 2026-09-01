import { NextResponse } from 'next/server';
import { getRequestUser } from '@/src/auth/auth';

export async function GET(request: Request) {
  const user = getRequestUser(request);
  return user ? NextResponse.json({ user }) : NextResponse.json({ user: null }, { status: 401 });
}
