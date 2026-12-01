import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { PrismaClient } from '@/prisma/generated/client/client';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  const { updateToken, newPassword } = await req.json();

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    console.error('JWT_SECRET is not defined in environment variables');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  if (!newPassword || String(newPassword).length < 6) {
    return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
  }

  try {
    const { email, pv } = jwt.verify(updateToken, jwtSecret) as { email: string; pv?: string };

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (!user) throw new Error('User not found');

    // Single-use: token only matches the password hash that existed when it was issued
    const currentPv = crypto.createHash('sha256').update(user.password || '').digest('hex').slice(0, 16);
    if (pv !== currentPv) throw new Error('Token already used');

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashed } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Invalid or expired reset token' }, { status: 400 });
  } finally {
    await prisma.$disconnect();
  }
}