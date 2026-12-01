import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import bcrypt from 'bcryptjs';
import { requireRole } from '@/lib/session';

const prisma = new PrismaClient();

const ROLES = ['ADMIN', 'COACH', 'CLIENT'];
const STATUSES = ['ACTIVE', 'SUSPENDED'];
const MIN_PASSWORD = 6; // matches the forgot-password flow

// Never return password hashes or secrets
const SAFE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  isAdminCreated: true,
  createdAt: true,
} as const;

export async function POST(request: Request) {
  const auth = await requireRole('ADMIN');
  if (!auth.ok) return auth.res;

  try {
    const body = await request.json();
    const { name, password, role } = body;
    const email = String(body.email || '').trim().toLowerCase();

    if (!email || !password || !name) {
      return NextResponse.json({ success: false, error: 'Name, email, and password are required' }, { status: 400 });
    }
    if (String(password).length < MIN_PASSWORD) {
      return NextResponse.json({ success: false, error: `Password must be at least ${MIN_PASSWORD} characters` }, { status: 400 });
    }
    if (role !== undefined && !ROLES.includes(role)) {
      return NextResponse.json({ success: false, error: 'Invalid role' }, { status: 400 });
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingUser) {
      return NextResponse.json({ success: false, error: 'User already exists' }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await (prisma as any).user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: role || 'CLIENT',
        status: 'ACTIVE',
        isAdminCreated: true, // flagged as admin provisioned
      },
      select: SAFE_SELECT,
    });

    return NextResponse.json({ success: true, user: newUser }, { status: 201 });
  } catch (error: any) {
    console.error('Create User Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole('ADMIN');
  if (!auth.ok) return auth.res;

  try {
    const body = await request.json();
    const { id, status, role, password } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ success: false, error: 'Invalid or missing user ID' }, { status: 400 });
    }
    if (status !== undefined && !STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: 'Invalid status' }, { status: 400 });
    }
    if (role !== undefined && !ROLES.includes(role)) {
      return NextResponse.json({ success: false, error: 'Invalid role' }, { status: 400 });
    }
    if (password !== undefined && String(password).length < MIN_PASSWORD) {
      return NextResponse.json({ success: false, error: `Password must be at least ${MIN_PASSWORD} characters` }, { status: 400 });
    }
    if (status === undefined && role === undefined && password === undefined) {
      return NextResponse.json({ success: false, error: 'Nothing to update' }, { status: 400 });
    }

    // Stop an admin from locking themselves out of the dashboard
    if (id === auth.user.id && (status === 'SUSPENDED' || (role !== undefined && role !== 'ADMIN'))) {
      return NextResponse.json(
        { success: false, error: 'You cannot suspend or demote your own account.' },
        { status: 400 }
      );
    }

    const data: Record<string, any> = {};
    if (status !== undefined) data.status = status;
    if (role !== undefined) data.role = role;
    if (password !== undefined) data.password = await bcrypt.hash(String(password), 10);

    const updatedUser = await (prisma as any).user.update({
      where: { id },
      data,
      select: SAFE_SELECT,
    });

    return NextResponse.json({ success: true, user: updatedUser }, { status: 200 });
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }
    console.error('Update User Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole('ADMIN');
  if (!auth.ok) return auth.res;

  try {
    const body = await request.json();
    const { id } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ success: false, error: 'Invalid or missing user ID' }, { status: 400 });
    }
    if (id === auth.user.id) {
      return NextResponse.json({ success: false, error: 'You cannot delete your own account.' }, { status: 400 });
    }

    await (prisma as any).user.delete({ where: { id } });

    return NextResponse.json({ success: true, message: 'User deleted successfully' }, { status: 200 });
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }
    console.error('Delete User Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}