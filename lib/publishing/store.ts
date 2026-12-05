/** @format */

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { integrationConnection, queuePost } from "@/db/schema";
import type { IntegrationRow, PostRow, PublishStore } from "./orchestrator.ts";

// Statuses a post may be published from. Drafts must be approved first;
// 'publishing' and 'published' are never claimable (duplicate protection).
const CLAIMABLE = ["scheduled", "failed"];

function toPost(r: typeof queuePost.$inferSelect): PostRow {
  return {
    id: r.id,
    userId: r.userId,
    platform: r.platform,
    status: r.status,
    content: r.content,
    scheduledFor: r.scheduledFor,
  };
}

export const drizzlePublishStore: PublishStore = {
  // One atomic UPDATE ... RETURNING: if two requests race, exactly one row
  // transitions and the other gets nothing back.
  async claimPost(userId, postId) {
    const [row] = await db
      .update(queuePost)
      .set({ status: "publishing", error: null, updatedAt: new Date() })
      .where(
        and(
          eq(queuePost.id, postId),
          eq(queuePost.userId, userId),
          inArray(queuePost.status, CLAIMABLE)
        )
      )
      .returning();
    return row ? toPost(row) : null;
  },

  async getPost(userId, postId) {
    const [row] = await db
      .select()
      .from(queuePost)
      .where(and(eq(queuePost.id, postId), eq(queuePost.userId, userId)))
      .limit(1);
    return row ? toPost(row) : null;
  },

  async getIntegration(userId, platform): Promise<IntegrationRow | null> {
    const [row] = await db
      .select()
      .from(integrationConnection)
      .where(
        and(
          eq(integrationConnection.userId, userId),
          eq(integrationConnection.platform, platform)
        )
      )
      .limit(1);
    return row
      ? {
          id: row.id,
          userId: row.userId,
          platform: row.platform,
          status: row.status,
          accountId: row.accountId,
          accountName: row.accountName,
          encryptedAccessToken: row.encryptedAccessToken,
          encryptedRefreshToken: row.encryptedRefreshToken,
          expiresAt: row.expiresAt,
          permissions: row.permissions,
        }
      : null;
  },

  async saveRefreshedTokens(integrationId, userId, tokens) {
    await db
      .update(integrationConnection)
      .set({
        encryptedAccessToken: tokens.encryptedAccessToken,
        encryptedRefreshToken: tokens.encryptedRefreshToken,
        expiresAt: tokens.expiresAt,
        lastChecked: new Date(),
        error: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrationConnection.id, integrationId),
          eq(integrationConnection.userId, userId)
        )
      );
  },

  async markIntegrationNeedsReauth(integrationId, userId, message) {
    await db
      .update(integrationConnection)
      .set({
        status: "needs_reauth",
        error: message,
        lastChecked: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrationConnection.id, integrationId),
          eq(integrationConnection.userId, userId)
        )
      );
  },

  async markPublished(userId, postId, at) {
    const rows = await db
      .update(queuePost)
      .set({
        status: "published",
        publishedAt: at,
        error: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(queuePost.id, postId),
          eq(queuePost.userId, userId),
          eq(queuePost.status, "publishing")
        )
      )
      .returning({ id: queuePost.id });
    return rows.length > 0;
  },

  async markFailed(userId, postId, error) {
    await db
      .update(queuePost)
      .set({ status: "failed", error, updatedAt: new Date() })
      .where(
        and(
          eq(queuePost.id, postId),
          eq(queuePost.userId, userId),
          eq(queuePost.status, "publishing")
        )
      );
  },
};
