/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { aiConfig, queuePost, styleGuide } from "@/db/schema";
import { getSession } from "@/lib/session";
import { decryptSecret } from "@/lib/crypto/secret";
import { generatePostsWithAI, type Platform } from "@/lib/ai/generatePosts";
import { AppError } from "@/lib/errors/AppError";
import { POST_MAX_LENGTH } from "@/lib/queue/limits";

type Ctx = { params: Promise<{ id: string }> };

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_LEN: Record<Platform, number> = POST_MAX_LENGTH;
const DEFAULT_SCHEDULE_DELAY_MS = 2 * 60 * 60 * 1000; // matches the client's "schedule" default

type PatchBody =
  | { op: "edit"; content?: unknown }
  | { op: "approve" }
  | { op: "schedule"; scheduledFor?: unknown }
  | { op: "regenerate" };

function fail(status: number, message: string, code?: string) {
  return NextResponse.json({ ok: false, message, code }, { status });
}

function serialize(r: typeof queuePost.$inferSelect) {
  return {
    id: r.id,
    platform: r.platform,
    status: r.status,
    content: r.content,
    createdAt: r.createdAt.toISOString(),
    scheduledFor: r.scheduledFor?.toISOString(),
    publishedAt: r.publishedAt?.toISOString(),
    error: r.error ?? undefined,
  };
}

// Loads the post only if it belongs to the signed-in user.
async function loadOwned(id: string, userId: string) {
  return db
    .select()
    .from(queuePost)
    .where(and(eq(queuePost.id, id), eq(queuePost.userId, userId)))
    .limit(1)
    .then((r) => r[0] ?? null);
}

async function authAndId(ctx: Ctx) {
  const session = await getSession();
  if (!session?.user) return { error: fail(401, "Unauthorized") } as const;
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return { error: fail(400, "Invalid post id") } as const;
  return { userId: session.user.id, id } as const;
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const a = await authAndId(ctx);
    if ("error" in a) return a.error;

    const body = (await req.json().catch(() => null)) as PatchBody | null;
    if (!body || typeof body !== "object" || typeof body.op !== "string") {
      return fail(400, "Invalid request body");
    }

    const post = await loadOwned(a.id, a.userId);
    if (!post) return fail(404, "Post not found");

    if (post.status === "published") {
      return fail(409, "Published posts can't be modified");
    }

    const platform = post.platform as Platform;
    const set: Partial<typeof queuePost.$inferInsert> = {
      updatedAt: new Date(),
    };

    switch (body.op) {
      case "edit": {
        const content =
          typeof body.content === "string" ? body.content.trim() : "";
        if (!content) return fail(400, "Content can't be empty");
        if (!(platform in MAX_LEN)) return fail(400, "Unsupported platform");
        if (content.length > MAX_LEN[platform]) {
          return fail(
            400,
            `${platform} posts can be at most ${MAX_LEN[platform]} characters`
          );
        }
        set.content = content;
        break;
      }

      case "approve": {
        if (post.status !== "draft" && post.status !== "failed") {
          return fail(409, "Only drafts or failed posts can be approved");
        }
        const existing = post.scheduledFor;
        set.status = "scheduled";
        set.scheduledFor =
          existing && existing.getTime() > Date.now()
            ? existing
            : new Date(Date.now() + DEFAULT_SCHEDULE_DELAY_MS);
        set.error = null;
        break;
      }

      case "schedule": {
        const raw = body.scheduledFor;
        const when = typeof raw === "string" ? new Date(raw) : null;
        if (!when || Number.isNaN(when.getTime())) {
          return fail(400, "scheduledFor must be a valid ISO date");
        }
        if (when.getTime() <= Date.now()) {
          return fail(400, "scheduledFor must be in the future");
        }
        set.status = "scheduled";
        set.scheduledFor = when;
        set.error = null;
        break;
      }

      case "regenerate": {
        if (!(platform in MAX_LEN)) return fail(400, "Unsupported platform");

        const sg = await db
          .select()
          .from(styleGuide)
          .where(eq(styleGuide.userId, a.userId))
          .limit(1)
          .then((r) => r[0] ?? null);
        if (!sg) return fail(400, "Complete setup first (style guide missing).");

        const cfg = await db
          .select()
          .from(aiConfig)
          .where(eq(aiConfig.userId, a.userId))
          .limit(1)
          .then((r) => r[0] ?? null);
        if (!cfg || !cfg.isActive) {
          return fail(400, "Add your AI config first (Profile → AI Config).");
        }

        const [generated] = await generatePostsWithAI({
          count: 1,
          platforms: [platform],
          styleGuide: {
            tone: sg.tone,
            topics: sg.topics ?? [],
            examples: (sg.examples ?? []).filter(Boolean),
            customInstructions: sg.customInstructions ?? "",
          },
          ai: {
            apiKey: decryptSecret(cfg.encryptedApiKey),
            model: cfg.model,
            baseUrl: cfg.baseUrl ?? null,
          },
        });
        set.content = generated.content;
        set.error = null;
        break;
      }

      default:
        return fail(400, "Unknown operation");
    }

    const [updated] = await db
      .update(queuePost)
      .set(set)
      .where(and(eq(queuePost.id, a.id), eq(queuePost.userId, a.userId)))
      .returning();

    if (!updated) return fail(404, "Post not found");
    return NextResponse.json({ ok: true, post: serialize(updated) });
  } catch (err) {
    console.error("PATCH /api/queue/[id] failed:", err);
    if (err instanceof AppError) return fail(err.status, err.message, err.code);
    return fail(500, "Failed to update post");
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const a = await authAndId(ctx);
    if ("error" in a) return a.error;

    const deleted = await db
      .delete(queuePost)
      .where(and(eq(queuePost.id, a.id), eq(queuePost.userId, a.userId)))
      .returning({ id: queuePost.id });

    if (deleted.length === 0) return fail(404, "Post not found");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/queue/[id] failed:", err);
    return fail(500, "Failed to delete post");
  }
}
