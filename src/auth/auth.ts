import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDatabase } from '@/src/storage/sqlite';

export const SESSION_COOKIE = 'workflow_studio_session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
export const USER_ROLES = ['builder', 'reviewer', 'administrator'] as const;
export type UserRole = typeof USER_ROLES[number];

export interface AuthUser { id: string; name: string; email: string; role: UserRole; createdAt: string }
type UserRow = { id: string; name: string; email: string; password_hash: string; role: UserRole; created_at: string };
type SessionUserRow = UserRow & { expires_at: string };

function sessionHash(token: string) { return createHash('sha256').update(token).digest('hex'); }
function publicUser(row: UserRow): AuthUser { return { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at }; }
function normalizeEmail(email: string) { return email.trim().toLowerCase(); }

export function validateSignup(input: { name?: unknown; email?: unknown; password?: unknown; role?: unknown }) {
  const errors: string[] = [];
  if (typeof input.name !== 'string' || input.name.trim().length < 2) errors.push('Name must contain at least 2 characters.');
  if (typeof input.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) errors.push('Enter a valid email address.');
  if (typeof input.password !== 'string' || input.password.length < 8) errors.push('Password must contain at least 8 characters.');
  if (!USER_ROLES.includes(input.role as UserRole)) errors.push('Choose a valid role.');
  return errors;
}

export function createUser(input: { name: string; email: string; password: string; role: UserRole }): AuthUser | null {
  const db = getDatabase();
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync(input.password, salt, 64).toString('hex')}`;
  const row: UserRow = { id: `user_${randomUUID()}`, name: input.name.trim(), email: normalizeEmail(input.email), password_hash: passwordHash, role: input.role, created_at: new Date().toISOString() };
  try {
    db.prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(row.id, row.name, row.email, row.password_hash, row.role, row.created_at);
    return publicUser(row);
  } catch (error) {
    if (error instanceof Error && /UNIQUE/i.test(error.message)) return null;
    throw error;
  }
}

export function authenticateUser(email: string, password: string): AuthUser | null {
  const row = getDatabase().prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(normalizeEmail(email)) as UserRow | undefined;
  if (!row) return null;
  const [salt, storedHex] = row.password_hash.split(':');
  if (!salt || !storedHex) return null;
  const stored = Buffer.from(storedHex, 'hex');
  const candidate = scryptSync(password, salt, stored.length);
  return stored.length === candidate.length && timingSafeEqual(stored, candidate) ? publicUser(row) : null;
}

export function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);
  getDatabase().prepare('INSERT INTO sessions (id_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(sessionHash(token), userId, expiresAt.toISOString(), now.toISOString());
  return { token, expiresAt };
}

export function deleteSession(token: string | undefined) {
  if (token) getDatabase().prepare('DELETE FROM sessions WHERE id_hash = ?').run(sessionHash(token));
}

export function userFromSessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const row = getDatabase().prepare(`SELECT users.*, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.id_hash = ?`).get(sessionHash(token)) as SessionUserRow | undefined;
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) { deleteSession(token); return null; }
  return publicUser(row);
}

function cookieToken(cookieHeader: string | null) {
  const encoded = cookieHeader?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  return encoded ? decodeURIComponent(encoded) : undefined;
}

export function getRequestUser(request: Request) { return userFromSessionToken(cookieToken(request.headers.get('cookie'))); }
export async function getCurrentUser() { return userFromSessionToken((await cookies()).get(SESSION_COOKIE)?.value); }
export async function requirePageUser() { const user = await getCurrentUser(); if (!user) redirect('/login'); return user; }

export const sessionCookieOptions = (expires: Date) => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', expires });
