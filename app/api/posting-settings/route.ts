/** @format */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db/drizzle";
import { postingSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { requireUser } from "@/lib/session";

export async function GET(req: NextRequest) {
  const user = await requireUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const settings = await db
      .select()
      .from(postingSettings)
      .where(eq(postingSettings.userId, user.id))
      .limit(1);

    if (settings.length === 0) {
      const defaultSettings = {
        id: nanoid(),
        userId: user.id,
        timezone: "UTC",
        windowStart: "08:00",
        windowEnd: "18:00",
        autopilotEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await db.insert(postingSettings).values(defaultSettings);

      return NextResponse.json({ settings: defaultSettings });
    }

    return NextResponse.json({ settings: settings[0] });
  } catch (error) {
    console.error("Failed to fetch posting settings:", error);
    return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { timezone, windowStart, windowEnd, autopilotEnabled } = body;

    const existing = await db
      .select()
      .from(postingSettings)
      .where(eq(postingSettings.userId, user.id))
      .limit(1);

    if (existing.length === 0) {
      const newSettings = {
        id: nanoid(),
        userId: user.id,
        timezone: timezone || "UTC",
        windowStart: windowStart || "08:00",
        windowEnd: windowEnd || "18:00",
        autopilotEnabled: autopilotEnabled ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await db.insert(postingSettings).values(newSettings);

      return NextResponse.json({ settings: newSettings });
    }

    const updated = await db
      .update(postingSettings)
      .set({
        ...(timezone && { timezone }),
        ...(windowStart && { windowStart }),
        ...(windowEnd && { windowEnd }),
        ...(autopilotEnabled !== undefined && { autopilotEnabled }),
        updatedAt: new Date(),
      })
      .where(eq(postingSettings.userId, user.id))
      .returning();

    return NextResponse.json({ settings: updated[0] });
  } catch (error) {
    console.error("Failed to update posting settings:", error);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}
