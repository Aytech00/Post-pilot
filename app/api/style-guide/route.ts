/** @format */

import { NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { styleGuide, user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/session"; 

type StyleGuidePayload = {
  tone: string;
  topics: string[];
  examples: string[];
  frequency: string;
  platforms: string[];
  customInstructions?: string;
};

//  GET: fetch current user's style guide (used by edit mode / dashboard)
export async function GET() {
  try {
    const u = await requireUser();

    const rows = await db
      .select()
      .from(styleGuide)
      .where(eq(styleGuide.userId, u.id))
      .limit(1);

    return NextResponse.json({
      ok: true,
      styleGuide: rows[0] ?? null,
    });
  } catch (err) {
    console.error("GET /api/style-guide failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to fetch style guide" },
      { status: 500 }
    );
  }
}

// POST: upsert style guide + mark onboarding complete (used by setup wizard)


export async function POST(req: Request) {

  try {
    const u = await requireUser();

    const body = (await req.json()) as StyleGuidePayload;

    if (
      !body?.tone ||
      !Array.isArray(body.topics) ||
      !Array.isArray(body.examples) ||
      !Array.isArray(body.platforms)
    ) {
      return NextResponse.json(
        { ok: false, message: "Invalid style guide payload" },
        { status: 400 }
      );
    }

    // ✅ Upsert style guide (no transaction needed)
    await db
      .insert(styleGuide)
      .values({
        id: randomUUID(),
        userId: u.id,
        tone: body.tone,
        topics: body.topics,
        examples: body.examples,
        platforms: body.platforms,
        frequency: body.frequency ?? "3",
        customInstructions: body.customInstructions ?? "",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      // IMPORTANT: requires unique constraint on styleGuide.userId
      .onConflictDoUpdate({
        target: styleGuide.userId,
        set: {
          tone: body.tone,
          topics: body.topics,
          examples: body.examples,
          platforms: body.platforms,
          frequency: body.frequency ?? "3",
          customInstructions: body.customInstructions ?? "",
          updatedAt: new Date(),
        },
      });

    // ✅ Mark onboarding complete
    await db
      .update(userTable)
      .set({ onboardingComplete: true, updatedAt: new Date() })
      .where(eq(userTable.id, u.id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/style-guide failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to save style guide" },
      { status: 500 }
    );
  }
}
