import { NextResponse } from 'next/server';
import os from 'os';
import { PrismaClient } from '@/prisma/generated/client/client';
import { requireRole } from '@/lib/session';

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic';

async function loadFeedback() {
  const model = (prisma as any).systemFeedback || (prisma as any).SystemFeedback;
  if (!model) return [];

  try {
    return await model.findMany({
      take: 20,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } },
    });
  } catch (e) {
    console.error('Feedback query with user relation failed, retrying without it:', e);
    try {
      return await model.findMany({ take: 20, orderBy: { createdAt: 'desc' } });
    } catch (e2) {
      console.error('Feedback query failed:', e2);
      return [];
    }
  }
}

export async function GET(request: Request) {
  const auth = await requireRole('ADMIN');
  if (!auth.ok) return auth.res;

  try {
    // --- 1. Systemic VM Telemetry ---
    const cpuLoad = os.loadavg();
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemoryPercentage = Number(((1 - freeMemory / totalMemory) * 100).toFixed(1));
    const vmUptimeSeconds = os.uptime();

    // --- 2. Database & Application Metrics ---
    // The User model has `recaps UserRecap[]`, so the delegate is `userRecap`.
    // Falls back to `sessionRecap` in case that model exists in your schema.
    const recapModel = (prisma as any).userRecap ?? (prisma as any).sessionRecap;
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [totalUsers, totalSessions, newUsers24h, users, feedbackList] = await Promise.all([
      prisma.user.count(),
      recapModel ? recapModel.count() : Promise.resolve(0),
      prisma.user.count({ where: { createdAt: { gte: oneDayAgo } } }),
      (prisma as any).user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          isAdminCreated: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      loadFeedback(),
    ]);

    return NextResponse.json({
      success: true,
      metrics: {
        totalUsers,
        totalSessions,
        newUsers24h,
      },
      systemTelemetry: {
        cpuLoad1m: cpuLoad[0].toFixed(2),
        cpuLoad5m: cpuLoad[1].toFixed(2),
        cpuLoad15m: cpuLoad[2].toFixed(2),
        memoryUsagePercent: usedMemoryPercentage,
        vmUptimeHours: (vmUptimeSeconds / 3600).toFixed(1),
        platform: os.platform(),
        arch: os.arch(),
      },
      users,
      feedbackList,
    }, { status: 200 });

  } catch (error: any) {
    console.error('Admin Dashboard API Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}