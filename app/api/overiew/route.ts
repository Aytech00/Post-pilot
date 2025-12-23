/** @format */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db/drizzle";
import { queuePost, postingSettings } from "@/db/schema";
import { eq, and, gte, lte, sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const scheduledCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(queuePost)
      .where(
        and(
          eq(queuePost.userId, session.user.id),
          eq(queuePost.status, "scheduled")
        )
      );

    const nextScheduled = await db
      .select()
      .from(queuePost)
      .where(
        and(
          eq(queuePost.userId, session.user.id),
          eq(queuePost.status, "scheduled"),
          gte(queuePost.scheduledFor, now)
        )
      )
      .orderBy(queuePost.scheduledFor)
      .limit(1);

    const publishedThisMonth = await db
      .select({ count: sql<number>`count(*)` })
      .from(queuePost)
      .where(
        and(
          eq(queuePost.userId, session.user.id),
          eq(queuePost.status, "published"),
          gte(queuePost.publishedAt, startOfMonth)
        )
      );

    const queuedCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(queuePost)
      .where(
        and(
          eq(queuePost.userId, session.user.id),
          eq(queuePost.status, "draft")
        )
      );

    const recentPosts = await db
      .select({
        id: queuePost.id,
        content: queuePost.content,
        platform: queuePost.platform,
        status: queuePost.status,
        scheduledFor: queuePost.scheduledFor,
        publishedAt: queuePost.publishedAt,
      })
      .from(queuePost)
      .where(eq(queuePost.userId, session.user.id))
      .orderBy(sql`${queuePost.createdAt} DESC`)
      .limit(5);

    const settings = await db
      .select()
      .from(postingSettings)
      .where(eq(postingSettings.userId, session.user.id))
      .limit(1);

    const nextPostTime = nextScheduled[0]?.scheduledFor
      ? new Date(nextScheduled[0].scheduledFor).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      : "No posts scheduled";

    return NextResponse.json({
      stats: {
        scheduled: Number(scheduledCount[0]?.count || 0),
        nextPost: nextPostTime,
        published: Number(publishedThisMonth[0]?.count || 0),
        queuedPosts: Number(queuedCount[0]?.count || 0),
      },
      recentPosts: recentPosts.map((post) => ({
        id: post.id,
        content: post.content,
        platform: post.platform,
        status: post.status,
        time:
          post.status === "scheduled" && post.scheduledFor
            ? new Date(post.scheduledFor).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              })
            : undefined,
      })),
      autopilotEnabled: settings[0]?.autopilotEnabled ?? true,
    });
  } catch (error) {
    console.error("Failed to fetch overview data:", error);
    return NextResponse.json(
      { error: "Failed to fetch overview data" },
      { status: 500 }
    );
  }
}
