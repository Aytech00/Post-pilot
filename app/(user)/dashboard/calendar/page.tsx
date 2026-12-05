/** @format */

import CalendarClient, {
  CalendarPost,
} from "@/features/dashboard/calendar/calendarclient";
import { db } from "@/db/drizzle";
import { postingSettings, queuePost } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { resolveTimeZone } from "@/lib/time/timezone";

export const dynamic = "force-dynamic";

// Only the signed-in user's posts that are scheduled AND have a real date.
// Drafts have no date; published/failed posts are not shown as "scheduled".
async function getScheduledPosts(userId: string): Promise<CalendarPost[]> {
  const rows = await db
    .select({
      id: queuePost.id,
      platform: queuePost.platform,
      content: queuePost.content,
      scheduledFor: queuePost.scheduledFor,
    })
    .from(queuePost)
    .where(
      and(
        eq(queuePost.userId, userId),
        eq(queuePost.status, "scheduled"),
        isNotNull(queuePost.scheduledFor)
      )
    )
    .orderBy(asc(queuePost.scheduledFor));

  return rows.flatMap((r) =>
    r.scheduledFor && (r.platform === "X" || r.platform === "LinkedIn")
      ? [
          {
            id: r.id,
            platform: r.platform,
            status: "scheduled" as const,
            content: r.content,
            scheduledFor: r.scheduledFor.toISOString(),
          },
        ]
      : []
  );
}

// The user's configured timezone (posting settings). Users who haven't saved
// settings get the column default, UTC. Invalid values fall back to UTC.
async function getTimeZone(userId: string): Promise<string> {
  const row = await db
    .select({ timezone: postingSettings.timezone })
    .from(postingSettings)
    .where(eq(postingSettings.userId, userId))
    .limit(1)
    .then((r) => r[0] ?? null);
  return resolveTimeZone(row?.timezone);
}

export default async function CalendarPage() {
  const u = await requireUser();

  let posts: CalendarPost[] = [];
  let timeZone = "UTC";
  let loadError = false;
  try {
    [posts, timeZone] = await Promise.all([
      getScheduledPosts(u.id),
      getTimeZone(u.id),
    ]);
  } catch (err) {
    console.error("Calendar: failed to load scheduled posts:", err);
    loadError = true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Calendar</h2>
        <p className="text-gray-600 mt-1">
          See what’s scheduled, move posts around, and keep your cadence
          consistent.
        </p>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="border border-red-200 bg-red-50 text-red-800 p-4 text-sm"
        >
          We couldn’t load your scheduled posts. Please refresh the page to try
          again.
        </div>
      ) : (
        <CalendarClient initialPosts={posts} timeZone={timeZone} />
      )}
    </div>
  );
}
