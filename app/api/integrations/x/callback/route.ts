 import { NextRequest, NextResponse } from "next/server";
 import { auth } from "@/lib/auth";
 import { db } from "@/db/drizzle";
 import { integrationConnection } from "@/db/schema";
 import { encryptToken } from "@/lib/encryption";
 import { eq, and } from "drizzle-orm";
 import { nanoid } from "nanoid";
import { requireUser } from "@/lib/session";
import { permissionsFromScope } from "@/lib/publishing/scopes";

 export async function GET(req: NextRequest) {
  const u = await requireUser()
   if (!u) {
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

   const savedState = req.cookies.get("x_oauth_state")?.value;
   const codeVerifier = req.cookies.get("x_code_verifier")?.value;

   if (
     !code ||
     !state ||
     !savedState ||
     state !== savedState ||
     !codeVerifier
   ) {
     return NextResponse.redirect(
       `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=invalid_state`
     );
   }

   try {
     const tokenResponse = await fetch(
       "https://api.twitter.com/2/oauth2/token",
       {
         method: "POST",
         headers: {
           "Content-Type": "application/x-www-form-urlencoded",
           Authorization: `Basic ${Buffer.from(
             `${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`
           ).toString("base64")}`,
         },
         body: new URLSearchParams({
           code,
           grant_type: "authorization_code",
           redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/integrations/x/callback`,
           code_verifier: codeVerifier,
         }),
       }
     );

     if (!tokenResponse.ok) {
       throw new Error("Token exchange failed");
     }

     const tokens = await tokenResponse.json();

     const userResponse = await fetch("https://api.twitter.com/2/users/me", {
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
           eq(integrationConnection.userId, u.id),
           eq(integrationConnection.platform, "X")
         )
       )
       .limit(1);

     if (existing.length > 0) {
       await db
         .update(integrationConnection)
         .set({
           status: "connected",
           accountName: `@${userData.data.username}`,
           accountId: userData.data.id,
           encryptedAccessToken: encryptToken(tokens.access_token),
           encryptedRefreshToken: tokens.refresh_token
             ? encryptToken(tokens.refresh_token)
             : null,
           expiresAt,
           permissions: permissionsFromScope(tokens.scope, "tweet.write", ["read", "write"]),
           connectedAt: new Date(),
           error: null,
           updatedAt: new Date(),
         })
         .where(eq(integrationConnection.id, existing[0].id));
     } else {
       await db.insert(integrationConnection).values({
         id: nanoid(),
         userId: u.id,
         platform: "X",
         status: "connected",
         accountName: `@${userData.data.username}`,
         accountId: userData.data.id,
         encryptedAccessToken: encryptToken(tokens.access_token),
         encryptedRefreshToken: tokens.refresh_token
           ? encryptToken(tokens.refresh_token)
           : null,
         expiresAt,
         permissions: permissionsFromScope(tokens.scope, "tweet.write", ["read", "write"]),
         connectedAt: new Date(),
       });
     }

     const response = NextResponse.redirect(
       `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?success=x_connected`
     );

     response.cookies.delete("x_oauth_state");
     response.cookies.delete("x_code_verifier");

     return response;
   } catch (error) {
     console.error("X OAuth error:", error);
     return NextResponse.redirect(
       `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/integrations?error=connection_failed`
     );
   }
 }