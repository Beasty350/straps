import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import { resetSessions } from '@/lib/helper/reset-store';
import { checkRateLimit } from '@/lib/helper/rate-limit';
import { generateOtp, hashOtp } from '@/lib/helper/email-otp';
import { sendOtpEmail } from '@/lib/helper/mailer';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Limits: 10 requests / 10 min per IP, 3 emails / 10 min per address
    if (
      !checkRateLimit(`forgot:ip:${ip}`, 10, 600).success ||
      !checkRateLimit(`forgot:mail:${email}`, 3, 600).success
    ) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }

    const resetToken = crypto.randomUUID();

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (user?.email) {
      const code = generateOtp();

      // Overwrites any previous session, so an earlier code stops working on resend
      resetSessions.set(email, {
        token: resetToken,
        otpHash: hashOtp(email, code),
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      try {
        await sendOtpEmail(user.email, code, 'reset');
      } catch (e) {
        console.error('Reset email failed:', e);
      }
    }

    // Identical response whether or not the account exists
    return NextResponse.json({ resetToken, requiresTOTP: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}