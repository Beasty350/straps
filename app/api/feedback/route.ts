export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { PrismaClient } from '@/prisma/generated/client';

const prisma = new PrismaClient();

/**
 * GET /api/feedback?userId=XYZ
 * Fetches a user's existing feedback submission (since userId is unique).
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Missing userId parameter." },
        { status: 400 }
      );
    }

    const feedback = await prisma.systemFeedback.findUnique({
      where: { userId },
    });

    return NextResponse.json({ success: true, data: feedback }, { status: 200 });
  } catch (error: any) {
    console.error("Error fetching system feedback:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch feedback." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/feedback
 * Upserts (creates or updates) the user's system feedback matching the unique userId schema.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, ratings, commentary } = body;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Missing userId." },
        { status: 401 }
      );
    }

    // Compute an overall rating integer (e.g., average of the category ratings)
    let avgRating = 5;
    if (ratings && typeof ratings === 'object') {
      const values = Object.values(ratings).filter((v): v is number => typeof v === 'number');
      if (values.length > 0) {
        const sum = values.reduce((a, b) => a + b, 0);
        avgRating = Math.round(sum / values.length);
      }
    }

    // Serialize category ratings breakdown together with the text comment into the commentary text field
    const serializedCommentary = JSON.stringify({
      ratingsBreakdown: ratings || {},
      textCommentary: commentary || ""
    });

    // Upsert ensures that if the user already submitted feedback, it gets updated instead of failing the unique constraint
    const feedbackRecord = await prisma.systemFeedback.upsert({
      where: { userId },
      update: {
        rating: avgRating,
        commentary: serializedCommentary,
      },
      create: {
        userId,
        rating: avgRating,
        commentary: serializedCommentary,
      },
    });

    return NextResponse.json(
      { success: true, message: "Feedback saved successfully.", data: feedbackRecord },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error saving system feedback:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal server error." },
      { status: 500 }
    );
  }
}