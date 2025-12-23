/** @format */

import IntegrationsClient, {
  IntegrationConnection,
} from "@/features/dashboard/integrations/integrations-client";
import { auth } from "@/lib/auth";
import { db } from "@/db/drizzle";
import { integrationConnection } from "@/db/schema";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return null;
  }

  const rawConnections = await db
    .select({
      platform: integrationConnection.platform,
      status: integrationConnection.status,
      accountName: integrationConnection.accountName,
      connectedAt: integrationConnection.connectedAt,
      permissions: integrationConnection.permissions,
      error: integrationConnection.error,
    })
    .from(integrationConnection)
    .where(eq(integrationConnection.userId, session.user.id));

  const connections: IntegrationConnection[] = rawConnections.map((c) => ({
    platform: c.platform as "X" | "LinkedIn",
    status: c.status as "connected" | "disconnected" | "needs_reauth",
    accountName: c.accountName || undefined,
    connectedAt: c.connectedAt?.toISOString() || undefined,
    permissions: c.permissions as Array<"read" | "write"> | undefined,
    error: c.error || undefined,
  }));

  // console.log(connections);
  

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900">Integrations</h2>
        <p className="text-gray-600 text-sm mt-1">
          Connect your accounts so PostPilot can publish automatically on your
          schedule.
        </p>
      </div>

      <IntegrationsClient initialConnections={connections} />
    </div>
  );
}
