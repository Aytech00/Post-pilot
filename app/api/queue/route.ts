/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { queuePost } from "@/db/schema";
import { getSession } from "@/lib/session";
import { POST_MAX_LENGTH } from "@/lib/queue/limits";

type PostStatus = "draft" | "scheduled" | "published" | "failed";

// GET: the signed-in user's queue (same shape/limit the queue page loads server-side)
export async function GET() {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const rows = await db
      .select()
      .from(queuePost)
      .where(eq(queuePost.userId, session.user.id))
      .orderBy(desc(queuePost.createdAt))
      .limit(200);

    const counts: Record<PostStatus, number> = {
      draft: 0,
      scheduled: 0,
      published: 0,
      failed: 0,
    };

    const posts = rows.map((r) => {
      const status = r.status as PostStatus;
      if (status in counts) counts[status] += 1;
      return {
        id: r.id,
        platform: r.platform,
        status,
        content: r.content,
        createdAt: r.createdAt.toISOString(),
        scheduledFor: r.scheduledFor?.toISOString(),
        publishedAt: r.publishedAt?.toISOString(),
        error: r.error ?? undefined,
      };
    });

    return NextResponse.json({ ok: true, posts, counts });
  } catch (err) {
    console.error("GET /api/queue failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to load queue" },
      { status: 500 }
    );
  }
}

type CreateBody = {
  platform?: unknown;
  content?: unknown;
  scheduledFor?: unknown;
};

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

// POST: manually add a scheduled post to the signed-in user's queue.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) return fail(401, "Unauthorized");

  try {
    const body = (await req.json().catch(() => null)) as CreateBody | null;
    if (!body || typeof body !== "object") {
      return fail(400, "Invalid request body");
    }

    const platform = body.platform;
    if (platform !== "X" && platform !== "LinkedIn") {
      return fail(400, "Platform must be X or LinkedIn");
    }

    const content =
      typeof body.content === "string" ? body.content.trim() : "";
    if (!content) return fail(400, "Content can't be empty");
    if (content.length > POST_MAX_LENGTH[platform]) {
      return fail(
        400,
        `${platform} posts can be at most ${POST_MAX_LENGTH[platform]} characters`
      );
    }

    const when =
      typeof body.scheduledFor === "string"
        ? new Date(body.scheduledFor)
        : null;
    if (!when || Number.isNaN(when.getTime())) {
      return fail(400, "scheduledFor must be a valid ISO date");
    }
    if (when.getTime() <= Date.now()) {
      return fail(400, "scheduledFor must be in the future");
    }

    const now = new Date();
    const [row] = await db
      .insert(queuePost)
      .values({
        id: randomUUID(),
        userId: session.user.id,
        platform,
        status: "scheduled",
        content,
        scheduledFor: when,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        post: {
          id: row.id,
          platform: row.platform,
          status: row.status,
          content: row.content,
          createdAt: row.createdAt.toISOString(),
          scheduledFor: row.scheduledFor?.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/queue failed:", err);
    return fail(500, "Failed to create post");
  }
}
