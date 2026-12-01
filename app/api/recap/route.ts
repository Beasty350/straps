export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getMongoClient } from '@/lib/mongodb/mongodb';
import { PrismaClient } from '@/prisma/generated/client/client';
import { ObjectId } from 'mongodb';

// 🚨 CRITICAL FIX: Global Prisma Cache for Serverless
// This prevents Next.js from opening hundreds of connections and crashing with a 502 Bad Gateway.
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
const prisma = globalForPrisma.prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export async function POST(req: Request) {
    console.log("🟢 [API] /api/recap/session - POST Request started");
    const startTime = Date.now();

    try {
        console.log("⏳ [API] Parsing request body...");
        const body = await req.json();
        const { userId, menuId, summary, rawPoseData } = body;
        
        // Log the size of the payload to see if it's too big
        const payloadSizeMb = (JSON.stringify(body).length / (1024 * 1024)).toFixed(2);
        console.log(`✅ [API] Body parsed successfully. Size: ~${payloadSizeMb} MB`);

        if (parseFloat(payloadSizeMb) > 4.0) {
            console.warn("⚠️ WARNING: Payload size is dangerously close to serverless limits (4.5MB)!");
        }

        let insertedMongoId = null;

        // --- NEW: Safely Extract Rep Data for Injection ---
        const exercisesArr = summary?.exercises || [];
        const lightweightExercises = exercisesArr.map((ex: any) => ({
            exerciseName: ex.exerciseName || ex.name || 'UNKNOWN',
            repsDone: ex.repsDone !== undefined ? ex.repsDone : (ex.reps || 0),
            correctReps: ex.correctReps || 0,
            repsImprovement: ex.repsImprovement || 0,
            weight: ex.weight || 0,
            score: ex.score || 0,
            ui_summary: ex.ui_summary || {},
            precalculatedMetrics: ex.precalculatedMetrics || {}
        }));

        // Normalize and Inject Missing Rep Data into Raw Telemetry
        let sanitizedPoseData = rawPoseData;
        if (sanitizedPoseData && Array.isArray(sanitizedPoseData)) {
            sanitizedPoseData = JSON.parse(JSON.stringify(sanitizedPoseData)); // Deep copy
            sanitizedPoseData.forEach((ex: any, index: number) => {
                
                // Cross-reference with summary to ensure rep metrics aren't lost in raw data
                const summaryMatch = lightweightExercises[index] || {};
                ex.repsDone = ex.repsDone !== undefined ? ex.repsDone : (ex.reps !== undefined ? ex.reps : summaryMatch.repsDone || 0);
                ex.correctReps = ex.correctReps !== undefined ? ex.correctReps : (summaryMatch.correctReps || 0);
                ex.repsImprovement = ex.repsImprovement !== undefined ? ex.repsImprovement : (summaryMatch.repsImprovement || 0);
                ex.weight = ex.weight !== undefined ? ex.weight : (summaryMatch.weight || 0);
                ex.score = ex.score !== undefined ? ex.score : (summaryMatch.score || 0);
                ex.ui_summary = ex.ui_summary || summaryMatch.ui_summary || {};

                // Normalize negative timestamps
                if (ex.repetitions && Array.isArray(ex.repetitions)) {
                    ex.repetitions.forEach((rep: any) => {
                        if (rep.frames && rep.frames.length > 0) {
                            const startTs = rep.frames[0].timestamp;
                            if (startTs < 0) {
                                rep.frames.forEach((f: any) => {
                                    f.timestamp = parseFloat(Math.max(0, f.timestamp - startTs).toFixed(1));
                                });
                            }
                        }
                    });
                }
            });
        }

        // STEP 1: MONGODB (SPLIT ARCHITECTURE)
        try {
            console.log("⏳ [API] Connecting to MongoDB...");
            const mongoStartTime = Date.now();
            const client = await getMongoClient(); 
            const db = client.db("straps_sensor_data");
            console.log(`✅ [API] MongoDB Connected in ${Date.now() - mongoStartTime}ms`);
            
            // A. Insert the lightweight summary document
            console.log("⏳ [API] Inserting into session_summaries...");
            const summaryResult = await db.collection("session_summaries").insertOne({
                userId: String(userId),
                created_at: new Date(),
                exercise_summary: lightweightExercises.length ? lightweightExercises : undefined
            });
            
            insertedMongoId = summaryResult.insertedId.toString();

            // B. Insert the heavy raw data document, linking it to the summary
            console.log("⏳ [API] Inserting into raw_telemetry...");
            await db.collection("raw_telemetry").insertOne({
                sessionId: summaryResult.insertedId, // Links back to the summary ID
                userId: String(userId),
                exercise_data: sanitizedPoseData || []
            });

            console.log(`✅ [API] MongoDB Inserted. Summary ID: ${insertedMongoId}`);
            
        } catch (mongoErr: any) {
            console.error("❌ [API] MongoDB Failed:", mongoErr.message);
            return NextResponse.json({ error: "MongoDB Failed", reason: mongoErr.message }, { status: 500 });
        }

        // STEP 2: POSTGRESQL
        try {
            console.log("⏳ [API] Connecting to PostgreSQL (Prisma)...");
            const prismaStartTime = Date.now();
            
            let safeMenuId = menuId;
            if (!safeMenuId || safeMenuId === "" || safeMenuId === "null" || safeMenuId === "undefined" || safeMenuId === "free-mode") {
                safeMenuId = null;
            }

            const newRecap = await prisma.userRecap.create({
                data: {
                    userId: String(userId),    
                    menuId: safeMenuId ? String(safeMenuId) : null,    
                    sessionSummary: summary || null, 
                    mongodbId: insertedMongoId,
                    completedAt: new Date()
                }
            });

            console.log(`✅ [API] Postgres Inserted in ${Date.now() - prismaStartTime}ms. ID: ${newRecap.id}`);
            console.log(`🏁 [API] Request complete in ${Date.now() - startTime}ms`);
            
            return NextResponse.json({ success: true, recapId: newRecap.id, mongoId: insertedMongoId });

        } catch (prismaErr: any) {
            console.error("❌ [API] Prisma Failed:", prismaErr.message);
            return NextResponse.json({ error: "Prisma Schema Mismatch", reason: prismaErr.message }, { status: 500 });
        }

    } catch (error: any) {
        console.error("❌ [API] General Route Error (Likely Payload Too Large):", error.message);
        return NextResponse.json({ error: "API Route Error", reason: error.message }, { status: 500 });
    }
}

export async function GET(request: Request) {
    try {
        const userIdHeader = request.headers.get('x-user-id');
        const userId = userIdHeader || null;

        if (!userId) return NextResponse.json({ error: "Missing User ID" }, { status: 400 });

        let whereClause = {};

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (user?.role === 'COACH') {
            const coachClients = await prisma.user.findMany({
                where: { coachId: userId },
                select: { id: true }
            });
            const clientIds = coachClients.map(c => c.id);
            whereClause = { userId: { in: clientIds } };
        } else if (user?.role === 'CLIENT') {
            whereClause = { userId: userId };
        }

        const recaps = await prisma.userRecap.findMany({
            where: whereClause,
            take: 50,
            include: {
                user: { select: { name: true, id: true } },
                menu: { select: { id: true, name: true } } 
            },
            orderBy: { completedAt: 'desc' }
        });

        // --- NEW: Fetch Lightweight Summaries from Mongo to guarantee reps exist ---
        const client = await getMongoClient();
        const db = client.db("straps_sensor_data");

        const validMongoIds = recaps
            .map(s => s.mongodbId)
            .filter(id => id !== null && id !== undefined)
            .map(id => new ObjectId(id as string));

        const mongoDocs = await db.collection("session_summaries")
            .find({ _id: { $in: validMongoIds } })
            .toArray();

        const summaryMap: Record<string, any> = {};
        mongoDocs.forEach((doc: any) => {
            const id = doc._id.toString();
            summaryMap[id] = doc.exercise_summary || [];
        });

        const lightweightRecaps = recaps.map((recap: any) => ({
            ...recap,
            id: recap.id,
            created_at: recap.createdAt || recap.completedAt || new Date(),
            menuId: recap.menuId,
            sessionSummary: recap.sessionSummary,
            exerciseSummary: recap.mongodbId ? (summaryMap[recap.mongodbId] || []) : []
        }));

        return NextResponse.json(lightweightRecaps);

    } catch (error: any) {
        console.error("❌ [API] GET History Error:", error.message);
        return NextResponse.json({ error: 'Failed to fetch recaps', details: error.message }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 });
        
        const recap = await prisma.userRecap.findUnique({ where: { id } });

        if (!recap) {
            return NextResponse.json({ error: 'Recap not found' }, { status: 404 });
        }

        await prisma.userRecap.delete({ where: { id } });

        if (recap.mongodbId) {
            try {
                const client = await getMongoClient();
                const db = client.db("straps_sensor_data");
                const objId = new ObjectId(recap.mongodbId);
                
                // Delete from BOTH collections
                await db.collection("session_summaries").deleteOne({ _id: objId });
                await db.collection("raw_telemetry").deleteMany({ sessionId: objId });

            } catch (mongoErr) {}
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error("❌ [API] DELETE Error:", error.message);
        return NextResponse.json({ error: 'Failed to delete recap' }, { status: 500 });
    }
}