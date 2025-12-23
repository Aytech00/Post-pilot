/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { aiConfig } from "@/db/schema"; // <-- your table
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/session";
import { encryptSecret } from "@/lib/crypto/secret";

type Provider = "openai";

type AiConfigPayload = {
  provider: Provider; // "openai"
  apiKey: string; // raw key (NEVER return this)
  model: string; // e.g. "gpt-4o-mini"
  baseUrl?: string; // optional
};

export async function GET() {
  try {
    const u = await requireUser();

    const row = await db
      .select({
        provider: aiConfig.provider,
        model: aiConfig.model,
        baseUrl: aiConfig.baseUrl,
        isActive: aiConfig.isActive,
        updatedAt: aiConfig.updatedAt,
        createdAt: aiConfig.createdAt,
      })
      .from(aiConfig)
      .where(eq(aiConfig.userId, u.id))
      .limit(1)
      .then((r) => r[0] ?? null);


// console.log(row);

    return NextResponse.json({ ok: true, config: row });
  } catch (err) {
    console.error("GET /api/ai-config failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to fetch AI config" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const u = await requireUser();
    const body = (await req.json()) as AiConfigPayload;

    // basic validation
    if (!body?.provider || body.provider !== "openai") {
      return NextResponse.json(
        { ok: false, message: "Invalid provider" },
        { status: 400 }
      );
    }
    if (
      !body?.apiKey ||
      typeof body.apiKey !== "string" ||
      body.apiKey.length < 10
    ) {
      return NextResponse.json(
        { ok: false, message: "Invalid API key" },
        { status: 400 }
      );
    }
    if (!body?.model || typeof body.model !== "string") {
      return NextResponse.json(
        { ok: false, message: "Invalid model" },
        { status: 400 }
      );
    }

    const now = new Date();
    const encryptedApiKey = encryptSecret(body.apiKey.trim());

    // Upsert by userId (requires aiConfig.userId UNIQUE)
  const d =   await db
      .insert(aiConfig)
      .values({
        id: randomUUID(),
        userId: u.id,
        provider: body.provider,
        model: body.model,
        baseUrl: body.baseUrl?.trim() || null,
        encryptedApiKey,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: aiConfig.userId,
        set: {
          provider: body.provider,
          model: body.model,
          baseUrl: body.baseUrl?.trim() || null,
          encryptedApiKey,
          isActive: true,
          updatedAt: now,
        },
      });

// console.log(d);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/ai-config failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to save AI config" },
      { status: 500 }
    );
  }
}
