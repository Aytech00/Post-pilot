/** @format */

import { PublishError } from "../errors.ts";
import {
  REQUEST_TIMEOUT_MS,
  readJson,
  retryAfterSeconds,
  truncate,
} from "../http.ts";
import type { PlatformPublisher } from "../types.ts";

export const LINKEDIN_MAX_LENGTH = 3000;

// LinkedIn "little text format": these characters are markup in `commentary`
// and silently truncate or garble the post unless backslash-escaped.
const RESERVED = /[\\|{}@[\]()<>#*_~]/g;

export function escapeLinkedInCommentary(text: string): string {
  return text.replace(RESERVED, (c) => `\\${c}`);
}

export type LinkedInConfig = {
  // Posts API requires a YYYYMM version header; old versions get sunset.
  apiVersion?: string;
  apiBase?: string;
  now?: () => Date;
  timeoutMs?: number;
};

export const DEFAULT_LINKEDIN_API_VERSION = "202511";

function providerMessage(body: any): string {
  const m = body?.message;
  return typeof m === "string" ? truncate(m) : "";
}

export function createLinkedInPublisher(
  config: LinkedInConfig = {}
): PlatformPublisher {
  const apiBase = config.apiBase ?? "https://api.linkedin.com";
  const version = config.apiVersion ?? DEFAULT_LINKEDIN_API_VERSION;
  const now = config.now ?? (() => new Date());
  const timeoutMs = config.timeoutMs ?? REQUEST_TIMEOUT_MS;

  return {
    platform: "LinkedIn",

    validate(content) {
      if (!content.trim()) return "Post content is empty.";
      if (content.length > LINKEDIN_MAX_LENGTH) {
        return `LinkedIn posts can be at most ${LINKEDIN_MAX_LENGTH} characters (this one is ${content.length}).`;
      }
      return null;
    },

    async publish({ content, credentials, fetchImpl }) {
      // The author is the member's id, which the OAuth callback stored from
      // the OpenID `sub` claim.
      if (!credentials.accountId) {
        throw new PublishError(
          "needs_reauth",
          "The LinkedIn member id is missing. Reconnect your LinkedIn account."
        );
      }

      let res: Response;
      try {
        res = await fetchImpl(`${apiBase}/rest/posts`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            "Content-Type": "application/json",
            "LinkedIn-Version": version,
            "X-Restli-Protocol-Version": "2.0.0",
          },
          body: JSON.stringify({
            author: `urn:li:person:${credentials.accountId}`,
            commentary: escapeLinkedInCommentary(content),
            visibility: "PUBLIC",
            distribution: {
              feedDistribution: "MAIN_FEED",
              targetEntities: [],
              thirdPartyDistributionChannels: [],
            },
            lifecycleState: "PUBLISHED",
            isReshareDisabledByAuthor: false,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new PublishError(
          "network",
          "No response from LinkedIn. The post may or may not have been published; check your LinkedIn profile before retrying.",
          { ambiguous: true }
        );
      }

      if (res.status === 201 || res.status === 200) {
        // The new post's URN is returned in a header, not the body.
        const urn = res.headers.get("x-restli-id");
        if (!urn) {
          throw new PublishError(
            "provider_error",
            "LinkedIn returned an unexpected response. The post may have been published; check your LinkedIn profile before retrying.",
            { ambiguous: true }
          );
        }
        return {
          providerPostId: urn,
          url: `https://www.linkedin.com/feed/update/${urn}/`,
        };
      }

      const body = await readJson(res);
      const msg = providerMessage(body);

      if (res.status === 401) {
        throw new PublishError(
          "needs_reauth",
          "LinkedIn rejected the access token (expired or revoked). Reconnect your LinkedIn account."
        );
      }
      if (res.status === 403) {
        throw new PublishError(
          "insufficient_permissions",
          "LinkedIn denied permission to post. Reconnect your LinkedIn account and approve posting (w_member_social); the LinkedIn app also needs the “Share on LinkedIn” product."
        );
      }
      if (res.status === 426) {
        throw new PublishError(
          "provider_error",
          "LinkedIn no longer supports the configured API version. Update LINKEDIN_API_VERSION."
        );
      }
      if (res.status === 429) {
        const retry = retryAfterSeconds(res, now());
        throw new PublishError("rate_limited", "LinkedIn rate limit reached.", {
          retryAfterSeconds: retry,
        });
      }
      if (
        res.status === 422 &&
        (body?.serviceErrorCode === 65600 || /duplicate/i.test(msg))
      ) {
        throw new PublishError(
          "provider_error",
          "LinkedIn rejected this post as a duplicate. Change the text and try again."
        );
      }
      throw new PublishError(
        "provider_error",
        `LinkedIn returned an error (${res.status})${msg ? `: ${msg}` : "."}`
      );
    },
    // LinkedIn tokens (~60 days) can't be refreshed by standard apps:
    // expiry means the user must reconnect, so no `refresh` here.
  };
}
