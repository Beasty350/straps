import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';

const prisma = new PrismaClient();

export const SESSION_COOKIE = 'straps_session';
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours

type Role = 'ADMIN' | 'COACH' | 'CLIENT';
type SessionPayload = { sub: string; role: Role; typ: 'session' };

function secret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set');
  return s;
}

export function createSessionToken(user: { id: string; role: string }): string {
  return jwt.sign({ sub: user.id, role: user.role, typ: 'session' }, secret(), {
    expiresIn: MAX_AGE_SECONDS,
  });
}

// COOKIE_SECURE=true only once the site is served over HTTPS.
// A Secure cookie is never sent over plain http://<ip>:3000, so login would silently "not stick".
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
};

async function readSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const p = jwt.verify(token, secret()) as SessionPayload;
    // Reject other tokens signed with the same secret (e.g. the password-reset token)
    return p.typ === 'session' && p.sub ? p : null;
  } catch {
    return null;
  }
}

type Guard =
  | { ok: true; user: { id: string; role: Role } }
  | { ok: false; res: NextResponse };

// Re-checks the database on every call, so suspending or demoting a user takes effect immediately
export async function requireRole(...roles: Role[]): Promise<Guard> {
  const session = await readSession();
  if (!session) {
    return { ok: false, res: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, role: true, status: true },
  });
  if (!user || user.status === 'SUSPENDED') {
    return { ok: false, res: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) };
  }
  if (roles.length && !roles.includes(user.role as Role)) {
    return { ok: false, res: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }) };
  }
  return { ok: true, user: { id: user.id, role: user.role as Role } };
}