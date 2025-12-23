/** @format */
import QueueClient, {
  QueuePost,
} from "@/features/dashboard/queue/component/queue-client";
import { requireUser } from "@/lib/session";
import { db } from "@/db/drizzle";
import { queuePost } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const u = await requireUser();

  const rows = await db
    .select()
    .from(queuePost)
    .where(eq(queuePost.userId, u.id))
    .orderBy(desc(queuePost.createdAt))
    .limit(200);

  const posts: QueuePost[] = rows.map((r: any) => ({
    id: r.id,
    platform: r.platform,
    status: r.status,
    content: r.content,
    createdAt: r.createdAt.toISOString(),
    scheduledFor: r.scheduledFor ? r.scheduledFor.toISOString() : undefined,
    publishedAt: r.publishedAt ? r.publishedAt.toISOString() : undefined,
    error: r.error ?? undefined,
  }));

  const counts = posts.reduce(
    (acc, p) => {
      acc[p.status] += 1;
      return acc;
    },
    { draft: 0, scheduled: 0, published: 0, failed: 0 } as Record<
      QueuePost["status"],
      number
    >
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900">Content Queue</h2>
        <p className="text-gray-600 text-sm mt-1">
          Review drafts, approve posts, and manage your schedule.
        </p>
      </div>

      <QueueClient initialPosts={posts} initialCounts={counts} />
    </div>
  );
}
