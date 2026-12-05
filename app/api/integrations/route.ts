/** @format */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { integrationConnection } from "@/db/schema";
import { getSession } from "@/lib/session";

const PLATFORMS = ["X", "LinkedIn"] as const;
type Platform = (typeof PLATFORMS)[number];

function isPlatform(v: string | null): v is Platform {
  return PLATFORMS.includes(v as Platform);
}

// GET: list the signed-in user's connections.
// Only non-sensitive columns are selected — encrypted tokens never leave the DB.
export async function GET() {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await db
      .select({
        id: integrationConnection.id,
        platform: integrationConnection.platform,
        status: integrationConnection.status,
        accountName: integrationConnection.accountName,
        connectedAt: integrationConnection.connectedAt,
        permissions: integrationConnection.permissions,
        error: integrationConnection.error,
      })
      .from(integrationConnection)
      .where(eq(integrationConnection.userId, session.user.id));

    return NextResponse.json({
      connections: rows.map((c) => ({
        id: c.id,
        platform: c.platform,
        status: c.status,
        accountName: c.accountName ?? undefined,
        connectedAt: c.connectedAt?.toISOString(),
        permissions: c.permissions ?? undefined,
        error: c.error ?? undefined,
      })),
    });
  } catch (error) {
    console.error("GET /api/integrations failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch integrations" },
      { status: 500 }
    );
  }
}

// DELETE /api/integrations?platform=X|LinkedIn
// Keeps the row (the OAuth callbacks update an existing row) but wipes the
// stored credentials and marks it disconnected. Scoped to the current user.
export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const platform = new URL(req.url).searchParams.get("platform");
  if (!isPlatform(platform)) {
    return NextResponse.json(
      { error: "Invalid platform. Use X or LinkedIn." },
      { status: 400 }
    );
  }

  try {
    const updated = await db
      .update(integrationConnection)
      .set({
        status: "disconnected",
        accountName: null,
        accountId: null,
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        expiresAt: null,
        permissions: null,
        connectedAt: null,
        error: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrationConnection.userId, session.user.id),
          eq(integrationConnection.platform, platform)
        )
      )
      .returning({ id: integrationConnection.id });

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "No connection found for this platform" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/integrations failed:", error);
    return NextResponse.json(
      { error: "Failed to disconnect integration" },
      { status: 500 }
    );
  }
}
