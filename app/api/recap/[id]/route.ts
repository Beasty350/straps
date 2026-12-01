export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import { getMongoClient } from '@/lib/mongodb/mongodb';
import { ObjectId } from 'mongodb';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
const prisma = globalForPrisma.prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export async function GET(
    request: Request,
    props: { params: Promise<{ id: string }> }
) {
    const { searchParams } = new URL(request.url);
    const fetchTelemetry = searchParams.get('telemetry') === 'true';

    try {
        const params = await props.params;
        const id = params.id; 

        if (!id) {
            return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
        }

        const recap: any = await prisma.userRecap.findUnique({ 
            where: { id: id },
            include: { menu: true }
        });

        if (!recap) {
            return NextResponse.json({ error: 'Recap not found' }, { status: 404 });
        }

        // Re-inject Prisma metadata for frontend compatibility
        recap.sessionSummary = {
            ...(recap.sessionSummary || {}),
            completed: recap.isCompleted,
            session_duration: recap.sessionDuration 
        };

        // Default empty telemetry fields
        recap.heart_rate_summary = null;
        recap.heartRateSummary = null;
        recap.heart_rate_samples = [];
        recap.exerciseSummary = [];
        recap.exercise_data = [];
        recap.details = [];

        if (recap.mongodbId) {
            try {
                const client = await getMongoClient();
                const db = client.db("straps_sensor_data");
                const mongoDbIdStr = recap.mongodbId.toString();
                const isValidObjectId = ObjectId.isValid(mongoDbIdStr);
                const objectId = isValidObjectId ? new ObjectId(mongoDbIdStr) : null;

                // 1. Fetch Summary Document
                const summaryQuery = objectId ? { _id: objectId } : { _id: mongoDbIdStr };
                const summaryDoc = await db.collection("session_summaries").findOne(summaryQuery);

                if (summaryDoc) {
                    recap.exerciseSummary = summaryDoc.exercise_summary || summaryDoc.exerciseSummary || [];
                    recap.heart_rate_summary = summaryDoc.heart_rate_summary || summaryDoc.heartRateSummary || null;
                    recap.heartRateSummary = recap.heart_rate_summary;
                    recap.gaitSummary = summaryDoc.gait_summary || summaryDoc.gaitSummary || null;
                    recap.romSummary = summaryDoc.rom_summary || summaryDoc.romSummary || null;

                    // Fallback: If raw telemetry was stored inside summaryDoc itself
                    if (fetchTelemetry) {
                        if (summaryDoc.exercise_data || summaryDoc.exerciseData) {
                            recap.exercise_data = summaryDoc.exercise_data || summaryDoc.exerciseData || [];
                            recap.details = recap.exercise_data;
                        }
                        if (summaryDoc.heart_rate_samples || summaryDoc.heartRateSamples) {
                            recap.heart_rate_samples = summaryDoc.heart_rate_samples || summaryDoc.heartRateSamples || [];
                        }
                    }
                }

                // 2. Fetch Raw Telemetry Stream (Multi-key Query Strategy)
                if (fetchTelemetry && recap.exercise_data.length === 0) {
                    const queryConditions: any[] = [
                        { sessionId: mongoDbIdStr },
                        { recapId: id },
                        { userRecapId: id }
                    ];

                    if (objectId) {
                        queryConditions.unshift({ sessionId: objectId });
                        queryConditions.push({ _id: objectId });
                    }

                    const rawDoc = await db.collection("raw_telemetry").findOne({
                        $or: queryConditions
                    });

                    if (rawDoc) {
                        recap.exercise_data = rawDoc.exercise_data || rawDoc.exerciseData || rawDoc.details || [];
                        recap.details = recap.exercise_data;
                        recap.heart_rate_samples = rawDoc.heart_rate_samples || rawDoc.heartRateSamples || rawDoc.hr_samples || [];
                        recap.gaitData = rawDoc.gait_data || rawDoc.gaitData || null;
                        recap.romData = rawDoc.rom_data || rawDoc.romData || null;
                    }
                }

            } catch (e) {
                console.error("MongoDB Fetch Error:", e);
            }
        }

        return NextResponse.json(recap);

    } catch (error: any) {
        console.error("GET Recap Detail Error:", error);
        return NextResponse.json({ error: 'Failed to fetch recap', details: error.message }, { status: 500 });
    }
}