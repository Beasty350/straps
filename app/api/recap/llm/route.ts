import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client/client';
import { getMongoClient } from '@/lib/mongodb/mongodb';
import { ObjectId } from 'mongodb';

export const maxDuration = 300;

// CRITICAL FIX: Global Prisma Cache to prevent connection leaks
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
const prisma = globalForPrisma.prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

const BIFROST_URL = process.env.BIFROST_API_URL || "https://bifrost.hcm-lab.id/v1/chat/completions";
const BIFROST_API_KEY = process.env.BIFROST_API_KEY || "sk-bf-8d6fa16e-6389-409f-a6d7-72ce7e164208"; 
const BIFROST_MODEL = process.env.BIFROST_MODEL || "gemma-4-12b-it-q8";

export async function POST(req: Request) {
    console.log("[DEBUG] 1. POST request received for recap LLM generation.");
    try {
        const { recapId } = await req.json();
        console.log(`[DEBUG] 2. Parsed recapId: ${recapId}`);

        const recap = await prisma.userRecap.findUnique({
            where: { id: recapId },
            include: { user: true, menu: true }
        });

        if (!recap) {
            console.log("[DEBUG] Recap data not found in Postgres.");
            return NextResponse.json({ error: "Recap data not found" }, { status: 404 });
        }

        let exercises: any[] = [];
        let hrSummary: any = null;

        if (recap.mongodbId) {
            try {
                const client = await getMongoClient();
                const db = client.db("straps_sensor_data");
                
                // UPDATED: Query the new lightweight session_summaries collection
                const mongoData = await db.collection("session_summaries").findOne(
                    { _id: new ObjectId(recap.mongodbId) }
                );
                
                exercises = mongoData?.exercise_summary || [];
                hrSummary = mongoData?.heart_rate_summary || null;
            } catch (e) {
                console.error("[DEBUG] Failed to fetch data from Mongo for LLM", e);
            }
        }

        if (!exercises || exercises.length === 0) {
            return NextResponse.json({ error: "No biomechanical data found in session" }, { status: 404 });
        }

        const userName = recap.user?.name || 'the client';
        const userGender = recap.user?.gender ? ` (${recap.user.gender})` : '';
        let biomechanicalPrompt = `Workout for ${userName}${userGender}:\n`;

        exercises.slice(0, 3).forEach((ex, idx) => {
            const mainJoint = ex.precalculatedMetrics?.jointStats?.[0];
            const rom = mainJoint && !isNaN(mainJoint.min) && !isNaN(mainJoint.max) 
                ? `${Math.round(mainJoint.min)}-${Math.round(mainJoint.max)}°` 
                : 'N/A';
            
            const score = !isNaN(ex.score) ? Math.round(ex.score) : 0;
            const reps = ex.repsDone || ex.reps || 0;
            const weight = ex.weight || 0;
            const duration = ex.ui_summary?.duration_seconds || '?';

            biomechanicalPrompt += `${idx+1}. ${ex.exerciseName || 'Exercise'}: score ${score}/100, ${reps} reps @ ${weight}kg, TUT ${duration}s, ROM ${rom}\n`;
        });

        if (hrSummary && hrSummary.avg) {
            biomechanicalPrompt += `\nHeart rate summary: average ${hrSummary.avg} bpm, max ${hrSummary.max} bpm, min ${hrSummary.min} bpm.\n`;
        } else {
            biomechanicalPrompt += `\nHeart rate data: not available.\n`;
        }

        const promptText = `Physical therapist recap (2 paragraphs, no markdown):
                            1st para: Form score /100, ROM values (degrees) for primary joints, main issue.
                            ${hrSummary ? 'Include heart rate summary: average, max, min.' : ''}
                            2nd para: Weakest movement phase (descent/ascent/lockout). Recommend 1-2 exercise types (e.g., tempo, paused reps) with brief "why". End encouraging data-driven statement.

                            --- Example 1 (good form, high score) ---
                            Form score: 92/100. Primary joints: left knee ROM 105° (target 100–110°), right knee 108°. Main issue: slight asymmetry – right knee lags 3° in flexion. Heart rate average 132 bpm, peak 158 bpm.
                            Weakest phase: descent – right knee collapses inward during the last 20° of flexion. Recommendation: add tempo squats (3‑0‑3 count) and banded knee track drills to improve neuromuscular control and symmetric loading. Continue this pattern and you'll reach 95+ in two weeks.

                            --- Example 2 (low score, major corrections needed) ---
                            Form score: 68/100. Primary joints: left elbow ROM 45–130° (target 0–85° for up phase, 140–180° for down). Main issue: incomplete range of motion – stops 25° above full extension and 10° short of full flexion. Heart rate average 148 bpm, max 172 bpm.
                            Weakest phase: lockout – fails to fully extend elbows, reducing time under tension. Recommendation: implement isometric holds at end range (5 seconds) and slow eccentric hammer curls to strengthen the brachialis. Consistent work on end‑range strength will rapidly close the ROM gap.

                            Now generate a recap for the following data using the same two‑paragraph format. Omit heart rate section if no HR data is provided.

                            DATA:${biomechanicalPrompt}`;

        console.log("[DEBUG] Final Prompt:", promptText);

        const llmPayload = {
            model: BIFROST_MODEL,
            messages: [
                {
                    role: "user",
                    content: promptText
                }
            ]
        };

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120000);

        let llmRes;
        try {
            llmRes = await fetch(BIFROST_URL, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-api-key': BIFROST_API_KEY as string 
                },
                body: JSON.stringify(llmPayload),
                signal: controller.signal
            });
        } catch (fetchErr: any) {
            clearTimeout(timeoutId);
            throw new Error(`Bifrost connection failed: ${fetchErr.message}`);
        }
        clearTimeout(timeoutId);

        if (!llmRes.ok) {
            const errorText = await llmRes.text();
            throw new Error(`Bifrost API error (${llmRes.status}): ${errorText}`);
        }

        const llmData = await llmRes.json();
        
        console.log("[DEBUG] Raw Bifrost Response:", JSON.stringify(llmData, null, 2));

        const finalSummary = llmData.choices?.[0]?.message?.content 
            || llmData.choices?.[0]?.text 
            || llmData.response 
            || llmData.content 
            || "";

        if (!finalSummary) {
            console.error("[DEBUG] Received empty content. Raw data:", llmData);
            return NextResponse.json({ 
                success: false, 
                error: "Model returned an unexpected structure.",
                raw_response: llmData 
            }, { status: 502 });
        }

        const existingSummary = recap.sessionSummary as any || {};
        await prisma.userRecap.update({
            where: { id: recapId },
            data: {
                sessionSummary: {
                    ...existingSummary,
                    llmOverallFeedback: finalSummary
                }
            }
        });

        return NextResponse.json({ success: true, summary: finalSummary });

    } catch (error: any) {
        console.error("[DEBUG] LLM Generation Fatal Error:", error);
        return NextResponse.json({ 
            success: false, 
            error: "Failed to generate AI summary", 
            details: error?.message || String(error) 
        }, { status: 500 });
    }
}