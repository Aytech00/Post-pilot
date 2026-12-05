/** @format */

import { createLinkedInPublisher } from "./platforms/linkedin.ts";
import { createXPublisher } from "./platforms/x.ts";
import type { PlatformPublisher } from "./types.ts";

// platform name (as stored in queue_post.platform) -> publisher
export function createPublishers(
  env: Record<string, string | undefined> = process.env
): Record<string, PlatformPublisher> {
  const x = createXPublisher({
    clientId: env.X_CLIENT_ID,
    clientSecret: env.X_CLIENT_SECRET,
  });
  const linkedin = createLinkedInPublisher({
    apiVersion: env.LINKEDIN_API_VERSION || undefined,
  });
  return { [x.platform]: x, [linkedin.platform]: linkedin };
}
