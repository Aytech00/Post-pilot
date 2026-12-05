/** @format */

import { PublishError } from "../errors.ts";
import {
  REQUEST_TIMEOUT_MS,
  readJson,
  retryAfterSeconds,
  truncate,
} from "../http.ts";
import type {
  PlatformPublisher,
  RefreshedCredentials,
} from "../types.ts";

export const X_MAX_WEIGHTED_LENGTH = 280;
const X_URL_WEIGHT = 23; // X shortens every link to 23 characters

// X weights characters (twitter-text v3 config): most Latin/common
// punctuation ranges count 1, everything else (CJK, emoji, ...) counts 2,
// and every URL counts 23. This is an approximation of X's counter; X remains
// the authority and any mismatch surfaces as a provider error.
const LIGHT_RANGES: Array<[number, number]> = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];
const URL_RE = /https?:\/\/[^\s]+/gi;
const PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;

function codePointWeight(cp: number) {
  return LIGHT_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi) ? 1 : 2;
}

export function xWeightedLength(text: string): number {
  const normalized = text.normalize("NFC");
  let total = 0;

  const withoutUrls = normalized.replace(URL_RE, () => {
    total += X_URL_WEIGHT;
    return "";
  });

  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const { segment } of segmenter.segment(withoutUrls)) {
    if (PICTOGRAPHIC_RE.test(segment)) {
      total += 2; // a whole emoji (incl. ZWJ sequences) counts as 2
    } else {
      for (const ch of segment) total += codePointWeight(ch.codePointAt(0)!);
    }
  }
  return total;
}

export type XConfig = {
  clientId?: string;
  clientSecret?: string;
  apiBase?: string;
  now?: () => Date;
  timeoutMs?: number;
};

function providerDetail(body: any): string {
  const d = body?.detail ?? body?.title ?? body?.error_description ?? body?.error;
  return typeof d === "string" ? truncate(d) : "";
}

export function createXPublisher(config: XConfig = {}): PlatformPublisher {
  const apiBase = config.apiBase ?? "https://api.x.com";
  const now = config.now ?? (() => new Date());
  const timeoutMs = config.timeoutMs ?? REQUEST_TIMEOUT_MS;

  return {
    platform: "X",

    validate(content) {
      if (!content.trim()) return "Post content is empty.";
      const len = xWeightedLength(content);
      if (len > X_MAX_WEIGHTED_LENGTH) {
        return `This post counts as ${len} characters on X (limit ${X_MAX_WEIGHTED_LENGTH}). Links count as ${X_URL_WEIGHT} and emoji/CJK characters count as 2.`;
      }
      return null;
    },

    async publish({ content, credentials, fetchImpl }) {
      let res: Response;
      try {
        res = await fetchImpl(`${apiBase}/2/tweets`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ text: content }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new PublishError(
          "network",
          "No response from X. The post may or may not have been published; check your X profile before retrying.",
          { ambiguous: true }
        );
      }

      const body = await readJson(res);

      if (res.status === 200 || res.status === 201) {
        const id = body?.data?.id;
        if (typeof id !== "string" || !id) {
          throw new PublishError(
            "provider_error",
            "X returned an unexpected response. The post may have been published; check your X profile before retrying.",
            { ambiguous: true }
          );
        }
        const handle = credentials.accountName?.replace(/^@/, "");
        return {
          providerPostId: id,
          url: handle
            ? `https://x.com/${handle}/status/${id}`
            : `https://x.com/i/web/status/${id}`,
        };
      }

      const detail = providerDetail(body);

      if (res.status === 401) {
        throw new PublishError(
          "needs_reauth",
          "X rejected the access token (expired or revoked). Reconnect your X account."
        );
      }
      if (res.status === 403) {
        if (/duplicate/i.test(detail)) {
          throw new PublishError(
            "provider_error",
            "X rejected this post as duplicate content. Change the text and try again."
          );
        }
        if (/scope|oauth2 application/i.test(detail)) {
          throw new PublishError(
            "insufficient_permissions",
            "Your X connection doesn't allow posting (tweet.write). Reconnect your X account and approve posting."
          );
        }
        throw new PublishError(
          "provider_error",
          `X refused the request${detail ? `: ${detail}` : "."}`
        );
      }
      if (res.status === 429) {
        const retry = retryAfterSeconds(res, now());
        throw new PublishError(
          "rate_limited",
          `X rate limit reached${
            retry !== undefined ? `; try again in about ${Math.ceil(retry / 60)} min` : ""
          }.`,
          { retryAfterSeconds: retry }
        );
      }
      throw new PublishError(
        "provider_error",
        `X returned an error (${res.status})${detail ? `: ${detail}` : "."}`
      );
    },

    // X access tokens last ~2 hours; refresh tokens rotate on every use, so the
    // caller MUST persist the returned refreshToken.
    async refresh({ credentials, fetchImpl }): Promise<RefreshedCredentials> {
      if (!credentials.refreshToken) {
        throw new PublishError(
          "needs_reauth",
          "X access expired and no refresh token is stored. Reconnect your X account."
        );
      }
      if (!config.clientId || !config.clientSecret) {
        throw new PublishError(
          "provider_error",
          "X app credentials (X_CLIENT_ID / X_CLIENT_SECRET) are not configured on the server."
        );
      }

      let res: Response;
      try {
        res = await fetchImpl(`${apiBase}/2/oauth2/token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${Buffer.from(
              `${config.clientId}:${config.clientSecret}`
            ).toString("base64")}`,
          },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: credentials.refreshToken,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new PublishError("network", "Could not reach X to refresh the connection.");
      }

      const body = await readJson(res);

      if (res.ok && typeof body?.access_token === "string") {
        return {
          accessToken: body.access_token,
          refreshToken:
            typeof body.refresh_token === "string"
              ? body.refresh_token
              : credentials.refreshToken,
          expiresAt:
            typeof body.expires_in === "number"
              ? new Date(now().getTime() + body.expires_in * 1000)
              : null,
        };
      }

      if (res.status === 429) {
        throw new PublishError("rate_limited", "X rate limit reached while refreshing the connection.", {
          retryAfterSeconds: retryAfterSeconds(res, now()),
        });
      }
      if (res.status === 400 || res.status === 401) {
        throw new PublishError(
          "needs_reauth",
          "X no longer accepts the saved connection (refresh token expired or revoked). Reconnect your X account."
        );
      }
      throw new PublishError("provider_error", `X token refresh failed (${res.status}).`);
    },
  };
}
