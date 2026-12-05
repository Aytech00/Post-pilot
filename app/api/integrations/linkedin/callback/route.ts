/** @format */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db/drizzle";
import { integrationConnection } from "@/db/schema";
import { encryptToken } from "@/lib/encryption";
import { eq, and } from "drizzle-orm";
import { nanoid } from "nanoid";
import { permissionsFromScope } from "@/lib/publishing/scopes";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  if (!session?.user) {
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=unauthorized`
    );
  }

  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=${error}`
    );
  }

  const savedState = req.cookies.get("linkedin_oauth_state")?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=invalid_state`
    );
  }

  try {
    const tokenResponse = await fetch(
      "https://www.linkedin.com/oauth/v2/accessToken",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: process.env.LINKEDIN_CLIENT_ID!,
          client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
          redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/integrations/linkedin/callback`,
        }),
      }
    );

    if (!tokenResponse.ok) {
      throw new Error("Token exchange failed");
    }

    const tokens = await tokenResponse.json();

    const userResponse = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
      },
    });

    if (!userResponse.ok) {
      throw new Error("Failed to fetch user info");
    }

    const userData = await userResponse.json();

    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    const existing = await db
      .select()
      .from(integrationConnection)
      .where(
        and(
          eq(integrationConnection.userId, session.user.id),
          eq(integrationConnection.platform, "LinkedIn")
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(integrationConnection)
        .set({
          status: "connected",
          accountName: userData.name || userData.email,
          accountId: userData.sub,
          encryptedAccessToken: encryptToken(tokens.access_token),
          encryptedRefreshToken: tokens.refresh_token
            ? encryptToken(tokens.refresh_token)
            : null,
          expiresAt,
          permissions: permissionsFromScope(tokens.scope, "w_member_social", ["write"]),
          connectedAt: new Date(),
          error: null,
          updatedAt: new Date(),
        })
        .where(eq(integrationConnection.id, existing[0].id));
    } else {
      await db.insert(integrationConnection).values({
        id: nanoid(),
        userId: session.user.id,
        platform: "LinkedIn",
        status: "connected",
        accountName: userData.name || userData.email,
        accountId: userData.sub,
        encryptedAccessToken: encryptToken(tokens.access_token),
        encryptedRefreshToken: tokens.refresh_token
          ? encryptToken(tokens.refresh_token)
          : null,
        expiresAt,
        permissions: permissionsFromScope(tokens.scope, "w_member_social", ["write"]),
        connectedAt: new Date(),
      });
    }

    const response = NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?success=linkedin_connected`
    );

    response.cookies.delete("linkedin_oauth_state");

    return response;
  } catch (error) {
    console.error("LinkedIn OAuth error:", error);
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=connection_failed`
    );
  }
}
