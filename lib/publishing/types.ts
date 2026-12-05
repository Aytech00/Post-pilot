/** @format */

export type Platform = "X" | "LinkedIn";
export type FetchLike = typeof fetch;

// Decrypted credentials. These live only in server memory for the duration of
// one publish call; they are never returned to the browser or logged.
export type PlatformCredentials = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  accountId: string | null;
  accountName: string | null;
};

export type RefreshedCredentials = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
};

export type PublishedPost = {
  providerPostId: string;
  url: string | null;
};

// Everything platform-specific lives behind this interface. The shared
// orchestrator (orchestrator.ts) knows nothing about X or LinkedIn APIs.
export interface PlatformPublisher {
  platform: Platform;
  /** User-facing reason the content can't be published, or null if it's fine. */
  validate(content: string): string | null;
  publish(input: {
    content: string;
    credentials: PlatformCredentials;
    fetchImpl: FetchLike;
  }): Promise<PublishedPost>;
  /** Only for platforms whose tokens can be refreshed (X). */
  refresh?(input: {
    credentials: PlatformCredentials;
    fetchImpl: FetchLike;
  }): Promise<RefreshedCredentials>;
}
