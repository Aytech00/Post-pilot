/** @format */

import CalendarClient, {
  CalendarPost,
} from "@/features/dashboard/calendar/calendarclient";

export const dynamic = "force-dynamic";

function getMockScheduledPosts(): CalendarPost[] {
  return [
    {
      id: "c1",
      platform: "X",
      status: "scheduled",
      content:
        "Consistency hack: stop trying to ‘be creative daily’ — build a system that produces ideas on demand.",
      scheduledFor: "2025-12-21T14:00:00Z",
    },
    {
      id: "c2",
      platform: "LinkedIn",
      status: "scheduled",
      content:
        "We’re building PostPilot so you can post automatically without losing your voice. Here’s how we think about it...",
      scheduledFor: "2025-12-22T09:30:00Z",
    },
    {
      id: "c3",
      platform: "X",
      status: "scheduled",
      content:
        "3 content pillars that make posting effortless (with examples).",
      scheduledFor: "2025-12-23T18:00:00Z",
    },
    {
      id: "c4",
      platform: "LinkedIn",
      status: "scheduled",
      content:
        "If you’re busy, you don’t need more motivation — you need automation.",
      scheduledFor: "2025-12-26T08:00:00Z",
    },
  ];
}

export default async function CalendarPage() {
  const posts = getMockScheduledPosts();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Calendar</h2>
        <p className="text-gray-600 mt-1">
          See what’s scheduled, move posts around, and keep your cadence
          consistent.
        </p>
      </div>

      <CalendarClient initialPosts={posts} />
    </div>
  );
}
