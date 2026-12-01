import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { PrismaClient } from '@/prisma/generated/client/client';
import { resetSessions } from '@/lib/helper/reset-store';
import { checkRateLimit } from '@/lib/helper/rate-limit';
import { otpMatches, verifyAuthenticatorCode } from '@/lib/helper/email-otp';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const { token, resetToken } = body;

    if (!email || !token || !resetToken) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Brute-force protection for the 6-digit code: 5 tries / 10 min per email
    if (!checkRateLimit(`forgot:verify:${email}`, 5, 600).success) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }

    const session = resetSessions.get(email);
    if (!session || session.token !== resetToken || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: 'Reset session invalid or expired' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (!user) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const verified =
      otpMatches(email, token, session.otpHash) ||
      // Legacy fallback: old users can still use their Authenticator app
      (user.totpEnabled && !!user.totpSecret && verifyAuthenticatorCode(user.totpSecret, token));

    if (!verified) {
      return NextResponse.json({ error: 'Invalid code' }, { status: 401 });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('JWT_SECRET is not defined in environment variables');
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    // pv ties the token to the current password hash, so it stops working once the password changes
    const pv = crypto.createHash('sha256').update(user.password || '').digest('hex').slice(0, 16);
    const updateToken = jwt.sign({ email, pv }, jwtSecret, { expiresIn: '5m' });

    // Single-use: the code can't be replayed after success
    resetSessions.delete(email);

    return NextResponse.json({ updateToken });
  } catch (error) {
    console.error('Code verification error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}