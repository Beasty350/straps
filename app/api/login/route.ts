import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import bcrypt from 'bcryptjs';
import { syncRecapsFromMongo } from '@/lib/recap/syncRecapsFromMongo';
import { checkRateLimit } from '@/lib/helper/rate-limit';
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from '@/lib/session';

// Used when the email doesn't exist, so response time doesn't reveal which emails are registered
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

export async function POST(req: Request) {
  const prisma = new PrismaClient();

  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

    const body = await req.json().catch(() => null);
    const email = String(body?.email || '').trim().toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ success: false, error: 'Email and password are required' }, { status: 400 });
    }

    // Brute-force protection: 20 attempts / 10 min per IP, 10 / 10 min per email
    if (
      !checkRateLimit(`login:ip:${ip}`, 20, 600).success ||
      !checkRateLimit(`login:mail:${email}`, 10, 600).success
    ) {
      return NextResponse.json(
        { success: false, error: 'Too many login attempts. Please try again later.' },
        { status: 429 }
      );
    }

    // 1. Find the user (case-insensitive, since some stored emails have mixed case)
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    // 2. Verify the password first, so suspended status isn't revealed to someone without the password
    const isPasswordValid = await bcrypt.compare(password, user?.password || DUMMY_HASH);
    if (!user || !user.password || !isPasswordValid) {
      return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 });
    }

    // 3. Suspended accounts can't log in
    if (user.status === 'SUSPENDED') {
      return NextResponse.json(
        { success: false, error: 'Account is suspended. Please contact an administrator.' },
        { status: 403 }
      );
    }

    // 4. Sync recaps from MongoDB (clients only); a failure here must never block login
    if (user.role === 'CLIENT') {
      try {
        const inserted = await syncRecapsFromMongo(prisma, user.id);
        if (inserted > 0) {
          console.log(`[login] synced ${inserted} recap(s) from Mongo for ${user.id}`);
        }
      } catch (syncError) {
        console.error(`[login] recap sync failed for ${user.id}:`, syncError);
      }
    }

    // 5. Strip the password hash and TOTP fields before sending anything to the browser
    const { password: _pw, totpSecret: _secret, totpEnabled: _enabled, ...safeUser } = user as any;

    // 6. Respond and set the signed HttpOnly session cookie
    const res = NextResponse.json({ success: true, user: safeUser }, { status: 200 });
    res.cookies.set(SESSION_COOKIE, createSessionToken({ id: user.id, role: user.role }), sessionCookieOptions);
    return res;
  } catch (error: any) {
    console.error('Login Route Error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 });
  return res;
}