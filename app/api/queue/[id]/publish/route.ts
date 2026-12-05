/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { publishQueuePost } from "@/lib/publishing/publish";

type Ctx = { params: Promise<{ id: string }> };

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const STATUS_BY_KIND = {
  not_found: 404,
  invalid_state: 409,
  validation: 400,
  not_connected: 409,
  needs_reauth: 409,
  insufficient_permissions: 409,
  rate_limited: 429,
  provider_error: 502,
  network: 504,
} as const;

// POST /api/queue/[id]/publish — publish one of the user's own posts now.
// No request body: the user id comes from the session and the content from
// the database, so the client can't influence what or where is published.
export async function POST(_req: Request, ctx: Ctx) {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  const { id } = await ctx.params;
  if (!ID_RE.test(id)) {
    return NextResponse.json(
      { ok: false, message: "Invalid post id" },
      { status: 400 }
    );
  }

  try {
    const outcome = await publishQueuePost(session.user.id, id);

    if (outcome.ok) {
      return NextResponse.json({
        ok: true,
        post: {
          id: outcome.postId,
          status: "published",
          publishedAt: outcome.publishedAt.toISOString(),
        },
        provider: {
          id: outcome.provider.providerPostId,
          url: outcome.provider.url,
        },
        warning: outcome.warning,
      });
    }

    const res = NextResponse.json(
      {
        ok: false,
        code: outcome.kind,
        message: outcome.message,
        retryAfterSeconds: outcome.retryAfterSeconds,
      },
      { status: STATUS_BY_KIND[outcome.kind] }
    );
    if (outcome.retryAfterSeconds !== undefined) {
      res.headers.set("Retry-After", String(outcome.retryAfterSeconds));
    }
    return res;
  } catch (err) {
    console.error(
      "POST /api/queue/[id]/publish failed:",
      err instanceof Error ? err.name : "unknown"
    );
    return NextResponse.json(
      { ok: false, message: "Failed to publish post" },
      { status: 500 }
    );
  }
}
