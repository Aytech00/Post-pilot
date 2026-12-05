/** @format */

import { PublishError, type PublishErrorKind } from "./errors.ts";
import { truncate } from "./http.ts";
import type {
  FetchLike,
  PlatformCredentials,
  PlatformPublisher,
  PublishedPost,
} from "./types.ts";

// Minimal row shapes the orchestrator needs (the Drizzle store maps to these).
export type PostRow = {
  id: string;
  userId: string;
  platform: string;
  status: string;
  content: string;
  scheduledFor: Date | null;
};

export type IntegrationRow = {
  id: string;
  userId: string;
  platform: string;
  status: string;
  accountId: string | null;
  accountName: string | null;
  encryptedAccessToken: string | null;
  encryptedRefreshToken: string | null;
  expiresAt: Date | null;
  permissions: string[] | null;
};

// All persistence goes through this interface so the lifecycle logic can be
// unit-tested without a database. Every method is scoped by userId.
export interface PublishStore {
  /** Atomically move scheduled|failed -> publishing. Null if not claimable. */
  claimPost(userId: string, postId: string): Promise<PostRow | null>;
  getPost(userId: string, postId: string): Promise<PostRow | null>;
  getIntegration(userId: string, platform: string): Promise<IntegrationRow | null>;
  saveRefreshedTokens(
    integrationId: string,
    userId: string,
    tokens: {
      encryptedAccessToken: string;
      encryptedRefreshToken: string | null;
      expiresAt: Date | null;
    }
  ): Promise<void>;
  markIntegrationNeedsReauth(
    integrationId: string,
    userId: string,
    message: string
  ): Promise<void>;
  /** publishing -> published. False if the row was no longer 'publishing'. */
  markPublished(userId: string, postId: string, at: Date): Promise<boolean>;
  /** publishing -> failed, with a safe error message. */
  markFailed(userId: string, postId: string, error: string): Promise<void>;
}

export type PublishDeps = {
  store: PublishStore;
  publishers: Record<string, PlatformPublisher | undefined>;
  encrypt: (plain: string) => string;
  decrypt: (enc: string) => string;
  fetchImpl: FetchLike;
  now: () => Date;
  log: (message: string, meta?: Record<string, unknown>) => void;
};

export type PublishFailureKind =
  | PublishErrorKind
  | "not_found"
  | "invalid_state";

export type PublishOutcome =
  | {
      ok: true;
      postId: string;
      publishedAt: Date;
      provider: PublishedPost;
      // Set when the provider accepted the post but we couldn't record it.
      warning?: string;
    }
  | {
      ok: false;
      kind: PublishFailureKind;
      message: string;
      retryAfterSeconds?: number;
    };

const REFRESH_SKEW_MS = 60_000;
const MAX_ERROR_LENGTH = 500;

function invalidStateMessage(status: string) {
  switch (status) {
    case "publishing":
      return "This post is already being published.";
    case "published":
      return "This post has already been published.";
    case "draft":
      return "Approve or schedule this draft before publishing it.";
    default:
      return `A post with status "${status}" can't be published.`;
  }
}

// Remove any secret that could have ended up in a message, then bound length.
function sanitize(message: string, secrets: string[]) {
  let out = message;
  for (const s of secrets) {
    if (s && s.length >= 8) out = out.split(s).join("[redacted]");
  }
  return truncate(out, MAX_ERROR_LENGTH);
}

export async function publishPost(
  deps: PublishDeps,
  input: { userId: string; postId: string }
): Promise<PublishOutcome> {
  const { store, log } = deps;
  const { userId, postId } = input;

  // 1. Atomic claim: only one caller can move a post into 'publishing'.
  const post = await store.claimPost(userId, postId);
  if (!post) {
    const existing = await store.getPost(userId, postId);
    if (!existing) {
      return { ok: false, kind: "not_found", message: "Post not found." };
    }
    return {
      ok: false,
      kind: "invalid_state",
      message: invalidStateMessage(existing.status),
    };
  }

  // Secrets seen during this attempt, for redaction only.
  const secrets: string[] = [];
  let integration: IntegrationRow | null = null;

  try {
    // Defense in depth: the store already filters by user.
    if (post.userId !== userId) {
      throw new PublishError("validation", "Post does not belong to this user.");
    }

    const publisher = deps.publishers[post.platform];
    if (!publisher) {
      throw new PublishError(
        "validation",
        `Publishing to "${post.platform}" isn't supported.`
      );
    }

    const invalid = publisher.validate(post.content);
    if (invalid) throw new PublishError("validation", invalid);

    // 2. This user's integration for this platform.
    integration = await store.getIntegration(userId, post.platform);
    if (
      !integration ||
      integration.userId !== userId ||
      integration.status === "disconnected" ||
      !integration.encryptedAccessToken
    ) {
      throw new PublishError(
        "not_connected",
        `Connect your ${post.platform} account in Integrations before publishing.`
      );
    }
    if (integration.status === "needs_reauth") {
      throw new PublishError(
        "needs_reauth",
        `Your ${post.platform} connection needs to be reauthorized. Reconnect it in Integrations.`
      );
    }
    if (!integration.permissions?.includes("write")) {
      throw new PublishError(
        "insufficient_permissions",
        `Your ${post.platform} connection doesn't have permission to post. Reconnect it and approve posting.`
      );
    }

    // 3. Decrypt (never leaves this function).
    let credentials: PlatformCredentials;
    try {
      credentials = {
        accessToken: deps.decrypt(integration.encryptedAccessToken),
        refreshToken: integration.encryptedRefreshToken
          ? deps.decrypt(integration.encryptedRefreshToken)
          : null,
        expiresAt: integration.expiresAt,
        accountId: integration.accountId,
        accountName: integration.accountName,
      };
    } catch {
      throw new PublishError(
        "needs_reauth",
        `Saved ${post.platform} credentials couldn't be read. Reconnect your account.`
      );
    }
    secrets.push(credentials.accessToken);
    if (credentials.refreshToken) secrets.push(credentials.refreshToken);

    const integ = integration;
    let refreshedThisAttempt = false;
    const refreshCredentials = async () => {
      if (!publisher.refresh || !credentials.refreshToken) {
        throw new PublishError(
          "needs_reauth",
          `Your ${post.platform} connection has expired. Reconnect it in Integrations.`
        );
      }
      const fresh = await publisher.refresh({
        credentials,
        fetchImpl: deps.fetchImpl,
      });
      secrets.push(fresh.accessToken);
      if (fresh.refreshToken) secrets.push(fresh.refreshToken);
      // Persist before using: refresh tokens may rotate, so losing the new one
      // would strand the connection.
      await store.saveRefreshedTokens(integ.id, userId, {
        encryptedAccessToken: deps.encrypt(fresh.accessToken),
        encryptedRefreshToken: fresh.refreshToken
          ? deps.encrypt(fresh.refreshToken)
          : null,
        expiresAt: fresh.expiresAt,
      });
      credentials = { ...credentials, ...fresh };
      refreshedThisAttempt = true;
    };

    // 4. Refresh proactively if the stored token is (nearly) expired.
    if (
      credentials.expiresAt &&
      credentials.expiresAt.getTime() - deps.now().getTime() <= REFRESH_SKEW_MS
    ) {
      await refreshCredentials();
    }

    // 5. Publish; on a 401 retry exactly once after a refresh.
    let provider: PublishedPost;
    try {
      provider = await publisher.publish({
        content: post.content,
        credentials,
        fetchImpl: deps.fetchImpl,
      });
    } catch (err) {
      if (
        err instanceof PublishError &&
        err.kind === "needs_reauth" &&
        !refreshedThisAttempt &&
        publisher.refresh &&
        credentials.refreshToken
      ) {
        await refreshCredentials();
        provider = await publisher.publish({
          content: post.content,
          credentials,
          fetchImpl: deps.fetchImpl,
        });
      } else {
        throw err;
      }
    }

    // 6. Record success. The provider already has the post, so a recording
    // problem must never be reported as a failed publish.
    const publishedAt = deps.now();
    try {
      const recorded = await store.markPublished(userId, postId, publishedAt);
      if (!recorded) {
        log("publish succeeded but post was no longer 'publishing'", {
          postId,
          platform: post.platform,
          providerPostId: provider.providerPostId,
        });
        return {
          ok: true,
          postId,
          publishedAt,
          provider,
          warning: "Published, but the queue entry changed while publishing.",
        };
      }
    } catch (err) {
      log("publish succeeded but recording it failed", {
        postId,
        platform: post.platform,
        providerPostId: provider.providerPostId,
        error: err instanceof Error ? err.message : "unknown",
      });
      return {
        ok: true,
        postId,
        publishedAt,
        provider,
        warning:
          "Published, but we couldn't update the queue. Do not publish this post again.",
      };
    }

    return { ok: true, postId, publishedAt, provider };
  } catch (err) {
    // 7. Consistent failure handling.
    const known = err instanceof PublishError ? err : null;
    const kind: PublishErrorKind = known?.kind ?? "provider_error";
    const message = sanitize(
      known?.message ?? "Unexpected error while publishing. Please try again.",
      secrets
    );

    if (!known) {
      log("unexpected publish error", {
        postId,
        error: err instanceof Error ? err.name : "unknown",
      });
    }

    try {
      await store.markFailed(userId, postId, message);
    } catch {
      log("could not record publish failure", { postId });
    }

    if (
      integration &&
      (kind === "needs_reauth" || kind === "insufficient_permissions")
    ) {
      try {
        await store.markIntegrationNeedsReauth(integration.id, userId, message);
      } catch {
        log("could not flag integration for reauth", { postId });
      }
    }

    return {
      ok: false,
      kind,
      message,
      retryAfterSeconds: known?.retryAfterSeconds,
    };
  }
}
