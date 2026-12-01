import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@/prisma/generated/client/client';
import { pendingRegistrations } from '@/lib/helper/pending-store';
import { checkRateLimit } from '@/lib/helper/rate-limit';
import { generateOtp, hashOtp } from '@/lib/helper/email-otp';
import { sendOtpEmail } from '@/lib/helper/mailer';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  const ipLimit = checkRateLimit(`register:init:${ip}`, 5, 60);
  if (!ipLimit.success) {
    return NextResponse.json(
      { error: `Too many attempts. Please try again in ${Math.ceil((ipLimit.reset - Date.now()) / 1000)} seconds.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const { password, name, role, customId, birthDate, gender } = body;
    const email = String(body.email || '').trim().toLowerCase();

    if (!email || !password || !name || !role || !customId) {
      return NextResponse.json(
        { error: 'Missing required fields: email, password, name, role, and customId are required.' },
        { status: 400 }
      );
    }

    // Per-email limit to prevent inbox spamming (3 emails / 10 min)
    const mailLimit = checkRateLimit(`register:mail:${email}`, 3, 600);
    if (!mailLimit.success) {
      return NextResponse.json(
        { error: `Too many attempts. Please try again in ${Math.ceil((mailLimit.reset - Date.now()) / 1000)} seconds.` },
        { status: 429 }
      );
    }

    let parsedBirthDate: Date | null = null;
    if (birthDate) {
      parsedBirthDate = new Date(birthDate);
      if (isNaN(parsedBirthDate.getTime())) {
        return NextResponse.json({ error: 'Invalid birth date format. Use YYYY-MM-DD.' }, { status: 400 });
      }
      const age = new Date().getFullYear() - parsedBirthDate.getFullYear();
      if (age < 13) {
        return NextResponse.json({ error: 'You must be at least 13 years old to register.' }, { status: 400 });
      }
    }

    const existingById = await prisma.user.findUnique({ where: { id: customId } });
    if (existingById) {
      return NextResponse.json({ error: 'This ID is already taken. Please choose another.' }, { status: 409 });
    }
    const existingByEmail = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingByEmail) {
      return NextResponse.json({ error: 'Email already registered.' }, { status: 409 });
    }

    const code = generateOtp();
    const hashedPassword = await bcrypt.hash(password, 10);

    // Overwrites any previous entry for this email, so an earlier code stops working on resend
    pendingRegistrations.set(email, {
      id: customId,
      email,
      password: hashedPassword,
      name,
      role,
      birthDate: parsedBirthDate,
      gender: gender || null,
      otpHash: hashOtp(email, code),
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    try {
      await sendOtpEmail(email, code, 'register');
    } catch (mailErr) {
      console.error('Registration email failed:', mailErr);
      pendingRegistrations.delete(email);
      return NextResponse.json(
        { error: 'Failed to send verification email. Please check the address and try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Registration init error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}