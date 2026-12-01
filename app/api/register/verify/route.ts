import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import { pendingRegistrations } from '@/lib/helper/pending-store';
import { syncRecapsFromMongo } from '@/lib/recap/syncRecapsFromMongo';
import { checkRateLimit } from '@/lib/helper/rate-limit';
import { otpMatches } from '@/lib/helper/email-otp';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    let email: string;
    let token: string;
    try {
      const body = JSON.parse(rawBody);
      email = String(body.email || '').trim().toLowerCase();
      token = body.token;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    if (!email || !token) {
      return NextResponse.json({ error: 'Email and verification code are required' }, { status: 400 });
    }

    // Stop brute-forcing the 6-digit code (5 tries / 10 min per email)
    const limit = checkRateLimit(`register:verify:${email}`, 5, 600);
    if (!limit.success) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }

    const pending = pendingRegistrations.get(email);
    if (!pending || pending.expiresAt < Date.now()) {
      return NextResponse.json({ error: 'Registration session expired. Please start over.' }, { status: 400 });
    }

    if (!otpMatches(email, token, pending.otpHash)) {
      return NextResponse.json({ error: 'Invalid verification code' }, { status: 400 });
    }

    const user = await prisma.user.create({
      data: {
        id: pending.id,
        email: pending.email,
        password: pending.password,
        name: pending.name,
        role: pending.role,
        birthDate: pending.birthDate,
        gender: pending.gender,
        totpSecret: null,
        totpEnabled: false,
      },
    });

    pendingRegistrations.delete(email);

    // Sync any existing Mongo sessions for this user ID (clients only).
    if (user.role === 'CLIENT') {
      try {
        const inserted = await syncRecapsFromMongo(prisma, user.id);
        if (inserted > 0) {
          console.log(`[register/verify] synced ${inserted} recap(s) from Mongo for ${user.id}`);
        }
      } catch (syncError) {
        console.error(`[register/verify] recap sync failed for ${user.id}:`, syncError);
      }
    }

    return NextResponse.json({ success: true, userId: user.id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}