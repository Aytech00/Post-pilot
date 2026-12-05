/** @format */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  X,
  Clock,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  createQueuePost,
  deleteQueue,
  fetchQueue,
  patchQueue,
} from "@/features/dashboard/queue/services/queue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { POST_MAX_LENGTH } from "@/lib/queue/limits";
import {
  addDaysToDay,
  dayKey,
  dayOf,
  fromZonedInputValue,
  toZonedInputValue,
} from "@/lib/time/timezone";

export type Platform = "X" | "LinkedIn";
export type CalendarStatus = "scheduled";

export type CalendarPost = {
  id: string;
  platform: Platform;
  status: CalendarStatus;
  content: string;
  scheduledFor: string; // ISO
};

type ViewMode = "week" | "month";

// Same limits the queue API enforces (shared constant).
const MAX_CONTENT_LENGTH: Record<Platform, number> = POST_MAX_LENGTH;

type Props = {
  initialPosts: CalendarPost[];
  // IANA timezone from the user's posting settings. All dates/times on this
  // page are shown and entered in this zone, not the browser's.
  timeZone: string;
};

// A "day" below is a calendar-date label: a Date at 00:00 UTC whose UTC fields
// are the y/m/d *in the user's timezone* (see lib/time/timezone.ts). It is not
// an instant, so day arithmetic is immune to DST.
const addDays = addDaysToDay;
function startOfWeek(d: Date) {
  // Monday start
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
  return addDaysToDay(d, (dow === 0 ? -6 : 1) - dow);
}
function formatDayLabel(d: Date) {
  return d.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
}
function formatMonthTitle(d: Date) {
  return d.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
function formatTime(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}
function formatFull(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString(undefined, {
    timeZone,
    timeZoneName: "short",
  });
}

function platformPill(platform: Platform) {
  return platform === "X" ? "bg-black text-white" : "bg-blue-600 text-white";
}

export default function CalendarClient({ initialPosts, timeZone }: Props) {
  const [mode, setMode] = useState<ViewMode>("week");
  const [cursor, setCursor] = useState<Date>(() =>
    dayOf(new Date(), timeZone)
  );
  const [posts, setPosts] = useState<CalendarPost[]>(initialPosts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add-post modal
  const [addOpen, setAddOpen] = useState(false);
  const [addPlatform, setAddPlatform] = useState<Platform>("X");
  const [addContent, setAddContent] = useState("");
  const [addWhen, setAddWhen] = useState(""); // datetime-local value, in timeZone
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Drawer edit mode
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);

  // Drawer
  const [openId, setOpenId] = useState<string | null>(null);
  const openPost = useMemo(
    () => posts.find((p) => p.id === openId) ?? null,
    [openId, posts]
  );

  // Switching to another post (or closing the drawer) discards any edit in progress.
  useEffect(() => {
    setEditing(false);
    setEditContent("");
    setEditError(null);
    setEditSuccess(null);
  }, [openId]);

  const range = useMemo(() => {
    if (mode === "week") {
      const start = startOfWeek(cursor);
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      return { start, days };
    }

    // Month grid: 6 rows x 7 cols
    const first = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1)
    );
    const gridStart = startOfWeek(first);
    const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    return { start: gridStart, days };
  }, [cursor, mode]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const p of posts) {
      const key = dayKey(dayOf(new Date(p.scheduledFor), timeZone));
      map.set(key, [...(map.get(key) ?? []), p]);
    }
    // sort within each day by time
    for (const [k, v] of map.entries()) {
      v.sort(
        (a, b) =>
          new Date(a.scheduledFor).getTime() -
          new Date(b.scheduledFor).getTime()
      );
      map.set(k, v);
    }
    return map;
  }, [posts, timeZone]);

  const goPrev = () => {
    if (mode === "week") setCursor((d) => addDays(d, -7));
    else
      setCursor(
        (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))
      );
  };

  const goNext = () => {
    if (mode === "week") setCursor((d) => addDays(d, 7));
    else
      setCursor(
        (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
      );
  };

  const todayKey = dayKey(dayOf(new Date(), timeZone));

  const goToday = () => setCursor(dayOf(new Date(), timeZone));

  const openAdd = () => {
    // Date/time is intentionally left blank: the user must choose it.
    setAddPlatform("X");
    setAddContent("");
    setAddWhen("");
    setAddError(null);
    setNotice(null);
    setAddOpen(true);
  };

  const submitAdd = async () => {
    const content = addContent.trim();
    const max = MAX_CONTENT_LENGTH[addPlatform];
    if (!content) return setAddError("Content can't be empty.");
    if (content.length > max) {
      return setAddError(`${addPlatform} posts can be at most ${max} characters.`);
    }
    const when = addWhen ? fromZonedInputValue(addWhen, timeZone) : null;
    if (!when || Number.isNaN(when.getTime())) {
      return setAddError("Choose a date and time.");
    }
    if (when.getTime() <= Date.now()) {
      return setAddError("Choose a date and time in the future.");
    }

    try {
      setAdding(true);
      setAddError(null);
      const res = await createQueuePost({
        platform: addPlatform,
        content,
        scheduledFor: when.toISOString(),
      });

      try {
        await refreshPosts();
      } catch {
        // Created but reload failed: show the saved post locally.
        const created = res?.post;
        if (created?.id && created.scheduledFor) {
          setPosts((prev) => [
            ...prev,
            {
              id: created.id,
              platform: created.platform,
              status: "scheduled",
              content: created.content,
              scheduledFor: created.scheduledFor,
            },
          ]);
        }
      }
      setCursor(dayOf(when, timeZone)); // jump to the week/month containing the new post
      setAddOpen(false);
      setNotice(
        `Post scheduled for ${formatFull(
          when.toISOString(),
          timeZone
        )}. It has not been published.`
      );
    } catch (e: any) {
      setAddError(e?.message ?? "Failed to create post");
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (post: CalendarPost) => {
    setEditContent(post.content);
    setEditError(null);
    setEditSuccess(null);
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setEditContent("");
    setEditError(null);
  };

  // Reload the calendar's posts (scheduled + dated only, same rule as the page).
  const refreshPosts = async () => {
    const data = await fetchQueue();
    setPosts(
      data.posts.flatMap((p) =>
        p.status === "scheduled" && p.scheduledFor
          ? [
              {
                id: p.id,
                platform: p.platform,
                status: "scheduled" as const,
                content: p.content,
                scheduledFor: p.scheduledFor,
              },
            ]
          : []
      )
    );
  };

  const saveEdit = async (post: CalendarPost) => {
    const content = editContent.trim();
    const max = MAX_CONTENT_LENGTH[post.platform];
    if (!content) {
      setEditError("Content can't be empty.");
      return;
    }
    if (content.length > max) {
      setEditError(`${post.platform} posts can be at most ${max} characters.`);
      return;
    }

    try {
      setSaving(true);
      setEditError(null);
      setEditSuccess(null);
      // Only content is sent: platform and schedule are left untouched.
      await patchQueue(post.id, { op: "edit", content });

      try {
        await refreshPosts();
      } catch {
        // Save succeeded but the reload failed: reflect the saved text locally.
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, content } : p))
        );
      }
      setEditing(false);
      setEditSuccess("Post updated.");
    } catch (e: any) {
      setEditError(e?.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  };

  // Persisted via the queue API; local state only changes once the server confirms.
  const removePost = async (id: string) => {
    try {
      setBusy(true);
      setError(null);
      await deleteQueue(id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
      if (openId === id) setOpenId(null);
    } catch (e: any) {
      setError(e?.message ?? "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const shiftPost = async (id: string, minutesDelta: number) => {
    const current = posts.find((p) => p.id === id);
    if (!current) return;
    const next = new Date(
      new Date(current.scheduledFor).getTime() + minutesDelta * 60_000
    ).toISOString();
    try {
      setBusy(true);
      setError(null);
      await patchQueue(id, { op: "schedule", scheduledFor: next });
      setPosts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, scheduledFor: next } : p))
      );
    } catch (e: any) {
      setError(e?.message ?? "Reschedule failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white border border-gray-200 p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              className="p-2 rounded-xl hover:bg-gray-100"
              aria-label="Previous"
            >
              <ChevronLeft className="w-5 h-5 text-gray-700" />
            </button>

            <button
              type="button"
              onClick={goNext}
              className="p-2 rounded-xl hover:bg-gray-100"
              aria-label="Next"
            >
              <ChevronRight className="w-5 h-5 text-gray-700" />
            </button>

            <button
              type="button"
              onClick={goToday}
              className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800"
            >
              Today
            </button>

            <div className="flex items-center gap-2 ml-1">
              <CalendarIcon className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-semibold text-gray-900">
                {mode === "week"
                  ? formatMonthTitle(cursor)
                  : formatMonthTitle(cursor)}
              </span>
              <span className="text-xs text-gray-500">({timeZone})</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            {/* Mode toggle */}
            <div className="flex items-center bg-gray-100 p-1 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setMode("week")}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  mode === "week"
                    ? "bg-white text-purple-600 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setMode("month")}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  mode === "month"
                    ? "bg-white text-purple-600 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Month
              </button>
            </div>

            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium shadow-sm"
            >
              + Add post
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="border border-green-200 bg-green-50 text-green-800 p-3 text-sm"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="border border-red-200 bg-red-50 text-red-800 p-3 text-sm"
        >
          {error}
        </div>
      )}

      {posts.length === 0 && (
        <div className="border border-gray-200 bg-gray-50 text-gray-700 p-4 text-sm">
          Nothing is scheduled yet. Approve or auto-schedule drafts in the{" "}
          <Link
            href="/dashboard/queue"
            className="text-purple-600 font-medium hover:underline"
          >
            content queue
          </Link>{" "}
          and they’ll show up here.
        </div>
      )}

      {/* Calendar grid */}
      <div className="bg-white border border-gray-200  overflow-hidden">
        {/* Header days */}
        <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-200">
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(startOfWeek(cursor), i);
            return (
              <div
                key={i}
                className="px-3 py-3 text-xs font-semibold text-gray-600"
              >
                {formatDayLabel(d)}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div
          className={`grid grid-cols-7 ${
            mode === "week" ? "auto-rows-[160px]" : "auto-rows-[140px]"
          }`}
        >
          {range.days.map((day) => {
            const key = dayKey(day);
            const dayPosts = postsByDay.get(key) ?? [];
            const isToday = key === todayKey;
            const isCurrentMonth = day.getUTCMonth() === cursor.getUTCMonth();

            return (
              <div
                key={key}
                className={`border-t border-gray-200 border-r last:border-r-0 p-2 sm:p-3 ${
                  mode === "month" && !isCurrentMonth
                    ? "bg-gray-50/60"
                    : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`text-xs font-semibold inline-flex items-center justify-center min-w-[28px] h-6 rounded-lg ${
                      isToday ? "bg-purple-600 text-white" : "text-gray-700"
                    }`}
                  >
                    {day.getUTCDate()}
                  </div>

                  <div className="hidden sm:block text-[11px] text-gray-400">
                    {mode === "week"
                      ? day.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          timeZone: "UTC",
                        })
                      : ""}
                  </div>
                </div>

                {/* Events */}
                <div className="mt-2 space-y-2">
                  {dayPosts.length === 0 ? (
                    <div className="text-[11px] text-gray-400">
                      {mode === "week" ? "No scheduled posts" : ""}
                    </div>
                  ) : (
                    <>
                      {dayPosts.slice(0, 3).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setOpenId(p.id)}
                          className="w-full text-left rounded-xl border border-gray-200 hover:border-purple-300 hover:bg-purple-50/40 transition-all p-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full ${platformPill(
                                p.platform
                              )}`}
                            >
                              {p.platform}
                            </span>
                            <span className="text-[10px] text-gray-500">
                              {formatTime(p.scheduledFor, timeZone)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-gray-900 line-clamp-2">
                            {p.content}
                          </p>
                        </button>
                      ))}

                      {dayPosts.length > 3 && (
                        <div className="text-[11px] text-gray-500">
                          +{dayPosts.length - 3} more
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add post modal */}
      <Dialog
        open={addOpen}
        onOpenChange={(o) => {
          if (!adding) setAddOpen(o);
        }}
      >
        <DialogContent className="bg-white text-gray-900 rounded-none sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add post</DialogTitle>
            <DialogDescription>
              Write a post and pick when it should be scheduled.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-gray-900 mb-2">
                Platform
              </p>
              <div className="flex items-center bg-gray-100 p-1 rounded-xl w-full">
                {(["X", "LinkedIn"] as const).map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    disabled={adding}
                    onClick={() => setAddPlatform(pl)}
                    className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      addPlatform === pl
                        ? "bg-white text-purple-600 shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {pl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="add-post-content"
                className="text-sm font-semibold text-gray-900 mb-2 block"
              >
                Content
              </label>
              <textarea
                id="add-post-content"
                value={addContent}
                onChange={(e) => setAddContent(e.target.value)}
                disabled={adding}
                rows={6}
                className="w-full p-3 bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm text-gray-900 disabled:opacity-60"
              />
              <div
                className={`text-xs mt-1 ${
                  addContent.trim().length > MAX_CONTENT_LENGTH[addPlatform]
                    ? "text-red-700"
                    : "text-gray-500"
                }`}
              >
                {addContent.trim().length}/{MAX_CONTENT_LENGTH[addPlatform]}
              </div>
            </div>

            <div>
              <label
                htmlFor="add-post-when"
                className="text-sm font-semibold text-gray-900 mb-2 block"
              >
                Date and time
              </label>
              <input
                id="add-post-when"
                type="datetime-local"
                value={addWhen}
                min={toZonedInputValue(new Date(), timeZone)}
                onChange={(e) => setAddWhen(e.target.value)}
                disabled={adding}
                className="w-full p-2.5 bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm text-gray-900 disabled:opacity-60"
              />
              <p className="text-xs text-gray-500 mt-1">
                Times are in {timeZone} (your posting settings timezone).
              </p>
            </div>

            {addError && (
              <div
                role="alert"
                className="border border-red-200 bg-red-50 text-red-800 p-3 text-sm"
              >
                {addError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={submitAdd}
                disabled={adding}
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {adding ? "Scheduling..." : "Schedule post"}
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                disabled={adding}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Drawer */}
      {openPost && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            onClick={() => setOpenId(null)}
            className="absolute inset-0 bg-black/30"
            aria-label="Close"
          />

          <div className="absolute right-0 top-0 h-full w-full sm:w-[520px] bg-white border-l border-gray-200 shadow-xl p-5 sm:p-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  Scheduled Post
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  <span
                    className={`text-xs px-2 py-1  ${platformPill(
                      openPost.platform
                    )}`}
                  >
                    {openPost.platform}
                  </span>
                  <span className="ml-2 inline-flex items-center gap-1 text-gray-600">
                    <Clock className="w-4 h-4" />
                    {formatFull(openPost.scheduledFor, timeZone)}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpenId(null)}
                className="p-2  hover:bg-gray-100"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              {editSuccess && !editing && (
                <div
                  role="status"
                  className="border border-green-200 bg-green-50 text-green-800 p-3 text-sm"
                >
                  {editSuccess}
                </div>
              )}

              {editing ? (
                <div className="space-y-2">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    disabled={saving}
                    rows={8}
                    aria-label="Post content"
                    className="w-full p-3 bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm text-gray-900 disabled:opacity-60"
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={
                        editContent.trim().length >
                        MAX_CONTENT_LENGTH[openPost.platform]
                          ? "text-red-700"
                          : "text-gray-500"
                      }
                    >
                      {editContent.trim().length}/
                      {MAX_CONTENT_LENGTH[openPost.platform]}
                    </span>
                    <span className="text-gray-500">
                      Platform and schedule stay the same.
                    </span>
                  </div>

                  {editError && (
                    <div
                      role="alert"
                      className="border border-red-200 bg-red-50 text-red-800 p-3 text-sm"
                    >
                      {editError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => saveEdit(openPost)}
                      disabled={
                        saving ||
                        !editContent.trim() ||
                        editContent.trim() === openPost.content
                      }
                      className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={saving}
                      className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-200  p-4">
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">
                    {openPost.content}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(openPost)}
                  disabled={
                    editing || saving || busy || openPost.status !== "scheduled"
                  }
                  title={
                    openPost.status !== "scheduled"
                      ? "Only scheduled posts can be edited"
                      : undefined
                  }
                  className="px-4 py-2.5  bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => removePost(openPost.id)}
                  disabled={busy || saving}
                  className="px-4 py-2.5  bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>

              <div className="bg-white border border-gray-200  p-4">
                <p className="text-sm font-semibold text-gray-900 mb-2">
                  Quick reschedule
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, -60)}
                    disabled={busy}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    -1h
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, -15)}
                    disabled={busy}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    -15m
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, 15)}
                    disabled={busy}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, 60)}
                    disabled={busy}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    +1h
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Later we’ll replace this with drag & drop + a real date/time
                  picker.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
