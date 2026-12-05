/** @format */

import { decryptToken, encryptToken } from "@/lib/encryption";
import { publishPost, type PublishOutcome } from "./orchestrator.ts";
import { createPublishers } from "./registry.ts";
import { drizzlePublishStore } from "./store.ts";

// Publish one of the signed-in user's queued posts right now.
// `userId` must come from the authenticated session, never from the client.
export function publishQueuePost(
  userId: string,
  postId: string
): Promise<PublishOutcome> {
  return publishPost(
    {
      store: drizzlePublishStore,
      publishers: createPublishers(),
      encrypt: encryptToken,
      decrypt: decryptToken,
      fetchImpl: fetch,
      now: () => new Date(),
      log: (message, meta) => console.error(`[publish] ${message}`, meta ?? {}),
    },
    { userId, postId }
  );
}
