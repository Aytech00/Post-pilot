/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { queuePost, styleGuide } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/session";

// Lagos time-ish scheduling: we'll just pick "09:00" local-like times.
// (True timezone scheduling comes later; this is good enough for MVP.)
const DEFAULT_HOURS = [9, 13, 17];

type Payload = {
  days?: number; // how far ahead to schedule (default 7)
  startAt?: string; // optional ISO start date
};

export async function POST(req: Request) {
  try {
    const u = await requireUser();
    const body = (await req.json().catch(() => ({}))) as Payload;

    const days = clampInt(body.days ?? 7, 1, 30);
    const start = body.startAt ? new Date(body.startAt) : new Date();

    const sg = await db
      .select()
      .from(styleGuide)
      .where(eq(styleGuide.userId, u.id))
      .limit(1)
      .then((r) => r[0] ?? null);

    if (!sg) {
      return NextResponse.json(
        { ok: false, message: "Style guide missing. Complete setup first." },
        { status: 400 }
      );
    }

    const freq = parseFrequency(sg.frequency ?? "3"); // posts/week by default
    const maxToSchedule = freq.postsToSchedule(days);

    if (maxToSchedule <= 0) {
      return NextResponse.json(
        {
          ok: false,
          message: "Frequency is set to 0. Update your style guide.",
        },
        { status: 400 }
      );
    }

    const drafts = await db
      .select({ id: queuePost.id, createdAt: queuePost.createdAt })
      .from(queuePost)
      .where(and(eq(queuePost.userId, u.id), eq(queuePost.status, "draft")))
      .orderBy(asc(queuePost.createdAt))
      .limit(maxToSchedule);

    if (drafts.length === 0) {
      return NextResponse.json({
        ok: true,
        scheduled: 0,
        message: "No drafts to schedule.",
      });
    }

    const scheduleTimes = buildScheduleTimes(start, days, drafts.length);

    const now = new Date();
    for (let i = 0; i < drafts.length; i++) {
      await db
        .update(queuePost)
        .set({
          status: "scheduled",
          scheduledFor: scheduleTimes[i],
          updatedAt: now,
          error: null,
        })
        .where(and(eq(queuePost.id, drafts[i].id), eq(queuePost.userId, u.id)));
    }

    return NextResponse.json({
      ok: true,
      scheduled: drafts.length,
      windowDays: days,
    });
  } catch (err) {
    console.error("POST /api/queue/auto-schedule failed:", err);
    return NextResponse.json(
      { ok: false, message: "Failed to auto-schedule" },
      { status: 500 }
    );
  }
}

function clampInt(n: number, min: number, max: number) {
  return Math.min(Math.max(Math.floor(n), min), max);
}

/**
 * Supports:
 * - "3" => 3/week (default)
 * - "3/week"
 * - "1/day"
 */
function parseFrequency(raw: string) {
  const s = String(raw).trim().toLowerCase();

  // "3"
  if (/^\d+$/.test(s)) {
    const perWeek = parseInt(s, 10);
    return {
      kind: "perWeek" as const,
      value: perWeek,
      postsToSchedule: (days: number) =>
        Math.max(0, Math.round((perWeek / 7) * days)),
    };
  }

  // "3/week"
  const weekMatch = s.match(/^(\d+)\s*\/\s*week$/);
  if (weekMatch) {
    const perWeek = parseInt(weekMatch[1], 10);
    return {
      kind: "perWeek" as const,
      value: perWeek,
      postsToSchedule: (days: number) =>
        Math.max(0, Math.round((perWeek / 7) * days)),
    };
  }

  // "1/day"
  const dayMatch = s.match(/^(\d+)\s*\/\s*day$/);
  if (dayMatch) {
    const perDay = parseInt(dayMatch[1], 10);
    return {
      kind: "perDay" as const,
      value: perDay,
      postsToSchedule: (days: number) => Math.max(0, perDay * days),
    };
  }

  // fallback
  return {
    kind: "perWeek" as const,
    value: 3,
    postsToSchedule: (days: number) => Math.max(0, Math.round((3 / 7) * days)),
  };
}

/**
 * Build N timestamps inside [start, start+days).
 * Evenly spreads over days and uses DEFAULT_HOURS slots.
 */
function buildScheduleTimes(start: Date, days: number, n: number) {
  const times: Date[] = [];
  const startDay = new Date(start);
  startDay.setMinutes(0, 0, 0);

  // create slot list
  const slots: Date[] = [];
  for (let d = 0; d < days; d++) {
    for (const h of DEFAULT_HOURS) {
      const dt = new Date(startDay);
      dt.setDate(startDay.getDate() + d);
      dt.setHours(h, 0, 0, 0);
      if (dt > start) slots.push(dt);
    }
  }

  // if not enough slots, just add hourly slots
  while (slots.length < n) {
    const last = slots[slots.length - 1] ?? new Date(start);
    const next = new Date(last.getTime() + 60 * 60 * 1000);
    slots.push(next);
  }

  // pick evenly from slots
  for (let i = 0; i < n; i++) {
    const idx = Math.floor((i / Math.max(1, n - 1)) * (slots.length - 1));
    times.push(slots[idx]);
  }

  // ensure strict increasing (avoid duplicates if n is small)
  for (let i = 1; i < times.length; i++) {
    if (times[i].getTime() <= times[i - 1].getTime()) {
      times[i] = new Date(times[i - 1].getTime() + 30 * 60 * 1000);
    }
  }

  return times;
}
