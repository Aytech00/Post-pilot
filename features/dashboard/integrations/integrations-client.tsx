/** @format */

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Link2,
  Unlink,
  RefreshCcw,
  ShieldCheck,
  Clock,
  Globe,
  ChevronDown,
  Loader2,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { PlatformBadge, PlatformIcon, StatusPill } from "./platformicon";
import CustomButton from "@/shared/ui/custom/custom-btn";

export type Platform = "X" | "LinkedIn";
export type ConnectionStatus = "connected" | "disconnected" | "needs_reauth";

export type IntegrationConnection = {
  id?: string;
  platform: Platform;
  status: ConnectionStatus;
  accountName?: string;
  connectedAt?: string;
  permissions?: Array<"read" | "write">;
  error?: string;
};

type Props = {
  initialConnections: IntegrationConnection[];
};

function fmt(iso?: string) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return "—";
  }
}

export default function IntegrationsClient({ initialConnections }: Props) {
  const basePlatforms: Platform[] = useMemo(() => ["X", "LinkedIn"], []);
  const [connections, setConnections] = useState<IntegrationConnection[]>(
    () => {
      const map = new Map<Platform, IntegrationConnection>();
      for (const c of initialConnections) map.set(c.platform, c);
      return basePlatforms.map(
        (p) => map.get(p) ?? { platform: p, status: "disconnected" }
      );
    }
  );

  const [timezone, setTimezone] = useState("UTC");
  const [windowStart, setWindowStart] = useState("08:00");
  const [windowEnd, setWindowEnd] = useState("18:00");
  const [autopilotAllowed, setAutopilotAllowed] = useState(true);

  const [loading, setLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);

  useEffect(() => {
    fetchConnections();
    fetchSettings();
  }, []);

  const fetchConnections = async () => {
    try {
      const res = await fetch("/api/integrations");
      if (!res.ok) throw new Error("Failed to fetch connections");
      const data = await res.json();

      const map = new Map<Platform, IntegrationConnection>();
      for (const c of data.connections) map.set(c.platform, c);

      setConnections(
        basePlatforms.map(
          (p) => map.get(p) ?? { platform: p, status: "disconnected" }
        )
      );
    } catch (error) {
      console.error("Failed to fetch connections:", error);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/posting-settings");
      if (!res.ok) throw new Error("Failed to fetch settings");
      const data = await res.json();

      setTimezone(data.settings.timezone);
      setWindowStart(data.settings.windowStart);
      setWindowEnd(data.settings.windowEnd);
      setAutopilotAllowed(data.settings.autopilotEnabled);
    } catch (error) {
      console.error("Failed to fetch settings:", error);
    }
  };

  const connect = async (platform: Platform) => {
    setLoading(true);
    try {
      const endpoint =
        platform === "X"
          ? "/api/integrations/x/connect"
          : "/api/integrations/linkedin/connect";

      const res = await fetch(endpoint, { method: "POST" });
      if (!res.ok) throw new Error("Failed to initiate OAuth");

      const data = await res.json();
      window.location.href = data.authUrl;
    } catch (error) {
      console.error("Connection error:", error);
      setLoading(false);
    }
  };

  const disconnect = async (platform: Platform) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/integrations?platform=${platform}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to disconnect");

      await fetchConnections();
    } catch (error) {
      console.error("Disconnect error:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    setSettingsLoading(true);
    try {
      const res = await fetch("/api/posting-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timezone,
          windowStart,
          windowEnd,
          autopilotEnabled: autopilotAllowed,
        }),
      });

      if (!res.ok) throw new Error("Failed to save settings");
      alert("Settings saved successfully!");
    } catch (error) {
      console.error("Save settings error:", error);
      alert("Failed to save settings");
    } finally {
      setSettingsLoading(false);
    }
  };

  const connectedCount = connections.filter(
    (c) => c.status === "connected"
  ).length;

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 border border-gray-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gray-900">
              {connectedCount === 0
                ? "No accounts connected"
                : `${connectedCount} account${
                    connectedCount > 1 ? "s" : ""
                  } connected`}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              Connect platforms to enable auto-publishing and analytics.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-gray-600 bg-white/70 border border-gray-200  px-3 py-2">
            <ShieldCheck className="w-4 h-4 text-gray-500" />
            We only post with your permission
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {connections.map((c) => (
          <div
            key={c.platform}
            className="bg-white border border-gray-200 p-6 hover:shadow-sm transition-shadow"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <PlatformIcon platform={c.platform} />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {c.platform === "X" ? "X (Twitter)" : "LinkedIn"}
                    </h3>
                    <PlatformBadge platform={c.platform} />
                  </div>
                  <div className="mt-2">
                    <StatusPill status={c.status} />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {c.status === "connected" && (
                  <Button
                    type="button"
                    onClick={() => disconnect(c.platform)}
                    disabled={loading}
                    className=" h-12  bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Unlink className="w-4 h-4" />
                    )}
                    Disconnect
                  </Button>
                )}

                {c.status === "disconnected" && (
                  <CustomButton
                    type="button"
                    onClick={() => connect(c.platform)}
                    disabled={loading}
                    className="px-3 py-2  disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Link2 className="w-4 h-4" />
                    )}
                    Connect
                  </CustomButton>
                )}

                {c.status === "needs_reauth" && (
                  <button
                    type="button"
                    onClick={() => connect(c.platform)}
                    disabled={loading}
                    className="px-3 py-2  bg-yellow-100 hover:bg-yellow-200 text-yellow-900 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCcw className="w-4 h-4" />
                    )}
                    Reconnect
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                <span className="inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-400" />
                  Connected:{" "}
                  <span className="text-gray-900">{fmt(c.connectedAt)}</span>
                </span>

                {c.accountName && (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                    Account:{" "}
                    <span className="text-gray-900">{c.accountName}</span>
                  </span>
                )}
              </div>

              {c.permissions?.length ? (
                <div className="flex flex-wrap gap-2">
                  {c.permissions.map((p) => (
                    <span
                      key={p}
                      className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200"
                    >
                      Permission: {p}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-500">
                  Permissions will appear after you connect.
                </div>
              )}

              {c.status === "needs_reauth" && c.error && (
                <div className=" border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
                  <p className="font-semibold mb-1">Action required</p>
                  <p>{c.error}</p>
                </div>
              )}

              {c.status === "disconnected" && (
                <div className=" border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                  <p className="font-semibold mb-1">Not connected</p>
                  <p className="text-sm">Connect to enable auto-publishing and post analytics.</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 r p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Posting Settings
            </h3>
            <p className="text-sm text-gray-600 mt-1">
              Control when PostPilot is allowed to publish.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-gray-50 border border-gray-200  p-4">
            <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-gray-500" />
              Timezone
            </p>
            <div className="mt-3 relative">
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full appearance-none px-3 py-2.5  bg-white border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              >
                <option value="Africa/Lagos">Africa/Lagos</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Used for scheduling & "best time to post".
            </p>
          </div>

          <div className="bg-gray-50 border border-gray-200 p-4">
            <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-gray-500" />
              Posting window
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input
                type="time"
                value={windowStart}
                onChange={(e) => setWindowStart(e.target.value)}
                className="w-full px-3 py-2.5  bg-white border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              />
              <input
                type="time"
                value={windowEnd}
                onChange={(e) => setWindowEnd(e.target.value)}
                className="w-full px-3 py-2.5  bg-white border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              />
            </div>
            <p className="text-xs text-gray-500 mt-2">
              PostPilot will only publish inside this window.
            </p>
          </div>

          <div className="bg-gray-50 border border-gray-200 p-4">
            <p className="text-sm font-semibold text-gray-900">
              Autopilot permission
            </p>
            <p className="text-xs text-gray-600 mt-1">
              Allow PostPilot to publish automatically when posts are scheduled.
            </p>

            <CustomButton
              type="button"
              onClick={() => setAutopilotAllowed((v) => !v)}
              className={`mt-4 w-full px-4 py-3  text-sm font-medium transition-colors ${
                autopilotAllowed
                  ? "bg-green-100 text-green-800 hover:bg-green-200"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {autopilotAllowed ? "Allowed" : "Not allowed (manual only)"}
            </CustomButton>

            <p className="text-xs text-gray-500 mt-2">
              You can pause autopilot anytime from the dashboard.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <CustomButton
            type="button"
            onClick={saveSettings}
            disabled={settingsLoading}
            className="px-5 py-3  disabled:opacity-50"
          >
            {settingsLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            Save settings
          </CustomButton>
        </div>
      </div>
    </div>
  );
}
