import { getMongoClient } from '@/lib/mongodb/mongodb';
import type { PrismaClient } from '@/prisma/generated/client/client';

export async function syncRecapsFromMongo(prisma: PrismaClient, userId: string): Promise<number> {
  const client = await getMongoClient();
  
  // UPDATED: Target lightweight session_summaries collection
  const col = client.db('straps_sensor_data').collection('session_summaries');

  const docs = await col
    .find({ userId: String(userId) }, { projection: { created_at: 1, exercise_summary: 1 } })
    .toArray();

  if (docs.length === 0) return 0;

  // Skip Mongo docs that already have a corresponding PostgreSQL recap
  const mongoIds = docs.map((d: any) => d._id.toString());
  const existing = await prisma.userRecap.findMany({
    where: { mongodbId: { in: mongoIds } },
    select: { mongodbId: true },
  });
  const linked = new Set(existing.map((r: { mongodbId: string | null }) => r.mongodbId));

  let inserted = 0;
  for (const doc of docs) {
    const mongodbId = doc._id.toString();
    if (linked.has(mongodbId)) continue;

    const createdAt = doc.created_at ? new Date(doc.created_at) : new Date();

    let totalSeconds = 0;
    for (const ex of (doc.exercise_summary as any[]) || []) {
      totalSeconds += parseFloat(ex?.ui_summary?.duration_seconds) || 0;
    }

    await prisma.userRecap.create({
      data: {
        userId: String(userId),
        menuId: null,
        isCompleted: true,
        sessionDuration: Math.round(totalSeconds),
        mongodbId,
        completedAt: createdAt,
        sessionSummary: { llmOverallFeedback: null },
      },
    });
    inserted++;
  }

  return inserted;
}