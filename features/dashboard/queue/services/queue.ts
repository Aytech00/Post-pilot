/** @format */

import { PostStatus, QueuePost } from "../component/queue-client";

export async function parseJsonSafe(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchQueue() {
  const res = await fetch("/api/queue", { cache: "no-store" });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Failed to load queue");
  return json as {
    ok: true;
    posts: QueuePost[];
    counts: Record<PostStatus, number>;
  };
}

export async function createQueuePost(body: {
  platform: "X" | "LinkedIn";
  content: string;
  scheduledFor: string; // ISO
}) {
  const res = await fetch("/api/queue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Create failed");
  return json;
}

export async function generateQueue(count: number) {
  const res = await fetch("/api/queue/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ count }),
  });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Generate failed");
  return json;
}

export async function autoScheduleQueue(days = 7) {
  const res = await fetch("/api/queue/auto-schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ days }),
  });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Auto-schedule failed");
  return json;
}

export async function patchQueue(id: string, body: any) {
  const res = await fetch(`/api/queue/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Update failed");
  return json;
}

export async function deleteQueue(id: string) {
  const res = await fetch(`/api/queue/${id}`, { method: "DELETE" });
  const json = await parseJsonSafe(res);
  if (!res.ok) throw new Error(json?.message ?? "Delete failed");
  return json;
}
