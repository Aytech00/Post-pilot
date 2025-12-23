/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { aiConfig, queuePost, styleGuide } from "@/db/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/session";
import { decryptSecret } from "@/lib/crypto/secret";
import { generatePostsWithAI } from "@/lib/ai/generatePosts";
import { AppError } from "@/lib/errors/AppError";

type Payload = { count?: number };

export async function POST(req: Request) {
  try {
    const u = await requireUser();
    const body = (await req.json().catch(() => ({}))) as Payload;

    const count = Math.min(Math.max(body.count ?? 5, 1), 20);

    const sg = await db
      .select()
      .from(styleGuide)
      .where(eq(styleGuide.userId, u.id))
      .limit(1)
      .then((r) => r[0] ?? null);

    if (!sg) {
      return NextResponse.json(
        { ok: false, message: "Complete setup first (style guide missing)." },
        { status: 400 }
      );
    }

    const cfg = await db
      .select()
      .from(aiConfig)
      .where(eq(aiConfig.userId, u.id))
      .limit(1)
      .then((r) => r[0] ?? null);

    if (!cfg || !cfg.isActive) {
      return NextResponse.json(
        {
          ok: false,
          message: "Add your AI config first (Profile → AI Config).",
        },
        { status: 400 }
      );
    }

    const platforms = (sg.platforms ?? []) as Array<"X" | "LinkedIn">;
    if (!platforms.length) {
      return NextResponse.json(
        { ok: false, message: "No platforms selected in your style guide." },
        { status: 400 }
      );
    }

    const apiKey = decryptSecret(cfg.encryptedApiKey);

    const generated = await generatePostsWithAI({
      count,
      platforms,
      styleGuide: {
        tone: sg.tone,
        topics: sg.topics ?? [],
        examples: (sg.examples ?? []).filter(Boolean),
        customInstructions: sg.customInstructions ?? "",
      },
      ai: {
        apiKey,
        model: cfg.model,
        baseUrl: cfg.baseUrl ?? null,
      },
    });

    const now = new Date();
    const rows = generated.map((p) => ({
      id: randomUUID(),
      userId: u.id,
      platform: p.platform,
      status: "draft" as const,
      content: p.content,
      createdAt: now,
      updatedAt: now,
    }));

    await db.insert(queuePost).values(rows);

    return NextResponse.json({ ok: true, draftsCreated: rows.length });
  } catch (err) {
      console.error("POST /api/queue/generate failed:", err);
      
      if (err instanceof AppError) {
        return NextResponse.json(
          { ok: false, code: err.code, message: err.message },
          { status: err.status }
        );
      }
    return NextResponse.json(
      { ok: false, message: "Failed to generate drafts" },
      { status: 500 }
    );
  }
}
