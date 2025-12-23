/** @format */
"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  X,
  Clock,
  Pencil,
  Trash2,
} from "lucide-react";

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

type Props = {
  initialPosts: CalendarPost[];
};

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function startOfWeek(d: Date) {
  // Monday start
  const x = startOfDay(d);
  const day = x.getDay(); // 0 Sun .. 6 Sat
  const diff = (day === 0 ? -6 : 1) - day;
  x.setDate(x.getDate() + diff);
  return x;
}
function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
function formatDayLabel(d: Date) {
  return d.toLocaleDateString(undefined, { weekday: "short" });
}
function formatMonthTitle(d: Date) {
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function formatFull(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString();
}

function platformPill(platform: Platform) {
  return platform === "X" ? "bg-black text-white" : "bg-blue-600 text-white";
}

export default function CalendarClient({ initialPosts }: Props) {
  const [mode, setMode] = useState<ViewMode>("week");
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [posts, setPosts] = useState<CalendarPost[]>(initialPosts);

  // Drawer
  const [openId, setOpenId] = useState<string | null>(null);
  const openPost = useMemo(
    () => posts.find((p) => p.id === openId) ?? null,
    [openId, posts]
  );

  const range = useMemo(() => {
    if (mode === "week") {
      const start = startOfWeek(cursor);
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      return { start, days };
    }

    // Month grid: 6 rows x 7 cols
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const gridStart = startOfWeek(first);
    const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    return { start: gridStart, days };
  }, [cursor, mode]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const p of posts) {
      const d = startOfDay(new Date(p.scheduledFor));
      const key = d.toISOString();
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
  }, [posts]);

  const goPrev = () => {
    if (mode === "week") setCursor((d) => addDays(d, -7));
    else setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  };

  const goNext = () => {
    if (mode === "week") setCursor((d) => addDays(d, 7));
    else setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  };

  const goToday = () => setCursor(new Date());

  const removePost = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
    if (openId === id) setOpenId(null);
  };

  // UI-only reschedule helpers
  const shiftPost = (id: string, minutesDelta: number) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const t = new Date(p.scheduledFor).getTime() + minutesDelta * 60_000;
        return { ...p, scheduledFor: new Date(t).toISOString() };
      })
    );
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
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium shadow-sm"
            >
              + Add post
            </button>
          </div>
        </div>
      </div>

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
            const key = startOfDay(day).toISOString();
            const dayPosts = postsByDay.get(key) ?? [];
            const isToday = sameDay(day, new Date());
            const isCurrentMonth = day.getMonth() === cursor.getMonth();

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
                    {day.getDate()}
                  </div>

                  <div className="hidden sm:block text-[11px] text-gray-400">
                    {mode === "week"
                      ? day.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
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
                              {formatTime(p.scheduledFor)}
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
                    {formatFull(openPost.scheduledFor)}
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
              <div className="bg-gray-50 border border-gray-200  p-4">
                <p className="text-sm text-gray-900 whitespace-pre-wrap">
                  {openPost.content}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  className="px-4 py-2.5  bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => removePost(openPost.id)}
                  className="px-4 py-2.5  bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>

              <div className="bg-white border border-gray-200  p-4">
                <p className="text-sm font-semibold text-gray-900 mb-2">
                  Quick reschedule (UI-only)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, -60)}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    -1h
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, -15)}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    -15m
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, 15)}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPost(openPost.id, 60)}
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
