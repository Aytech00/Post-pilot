/** @format */

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Zap,
  Plus,
  Settings,
  Brain,
  ArrowRight,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Loader2,
} from "lucide-react";
import { GSAPTransition } from "@/shared/ui/custom/gsap-transition";

type Platform = "X" | "LinkedIn";
type PostStatus = "draft" | "scheduled" | "published";

type RecentPost = {
  id: string;
  content: string;
  platform: string;
  status: string;
  time?: string;
};

type Stats = {
  scheduled: number;
  nextPost: string;
  published: number;
  queuedPosts: number;
};

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats>({
    scheduled: 0,
    nextPost: "Loading...",
    published: 0,
    queuedPosts: 0,
  });
  const [recentPosts, setRecentPosts] = useState<RecentPost[]>([]);
  const [autopilotOn, setAutopilotOn] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOverviewData();
  }, []);

  const fetchOverviewData = async () => {
    try {
      const res = await fetch("/api/dashboard/overview");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();

      setStats(data.stats);
      setRecentPosts(data.recentPosts);
      setAutopilotOn(data.autopilotEnabled);
    } catch (error) {
      console.error("Failed to fetch overview:", error);
    } finally {
      setLoading(false);
    }
  };

  const toggleAutopilot = async () => {
    try {
      const res = await fetch("/api/posting-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autopilotEnabled: !autopilotOn }),
      });

      if (res.ok) {
        setAutopilotOn(!autopilotOn);
      }
    } catch (error) {
      console.error("Failed to toggle autopilot:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <GSAPTransition>
      <div className="space-y-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold mb-2 text-gray-900">
              Welcome back!
            </h2>
            <p className="text-gray-600 text-sm mt-1">
              Here&apos;s what&apos;s happening with your posts
            </p>
          </div>

          <Link
            href="/dashboard/queue?new=1"
            className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-medium transition-all flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-5 h-5" />
            Generate Post
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 border border-gray-200 hover:shadow-lg transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-purple-50">
                <Calendar className="w-6 h-6 text-purple-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {stats.scheduled}
              </span>
            </div>
            <h3 className="text-sm font-medium text-gray-600">
              Scheduled Posts
            </h3>
            <p className="text-xs text-gray-500 mt-1">Next: {stats.nextPost}</p>
          </div>

          <div className="bg-white p-6 border border-gray-200 hover:shadow-lg transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-green-50">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {stats.published}
              </span>
            </div>
            <h3 className="text-sm font-medium text-gray-600">
              Published This Month
            </h3>
            <p className="text-xs text-gray-500 mt-1">Across all platforms</p>
          </div>

          <div className="bg-white p-6 border border-gray-200 hover:shadow-lg transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-blue-50">
                <Clock className="w-6 h-6 text-blue-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {stats.queuedPosts}
              </span>
            </div>
            <h3 className="text-sm font-medium text-gray-600">
              Posts in Queue
            </h3>
            <p className="text-xs text-gray-500 mt-1">Ready to publish</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 border border-gray-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">
                Recent Posts
              </h3>
              <Link
                href="/dashboard/queue"
                className="text-sm text-purple-600 hover:text-purple-700 font-medium flex items-center gap-1"
              >
                View all
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {recentPosts.length === 0 ? (
              <div className="border border-dashed border-gray-300 p-8 text-center">
                <p className="text-sm font-medium text-gray-900">
                  No posts yet.
                </p>
                <p className="text-sm text-gray-600 mt-1">
                  Generate your first post to start filling your queue.
                </p>
                <Link
                  href="/dashboard/queue?new=1"
                  className="inline-flex mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium"
                >
                  Generate Post
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {recentPosts.map((post) => (
                  <div
                    key={post.id}
                    className="flex items-start gap-4 p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <div
                      className={`p-2 ${
                        post.platform === "X" ? "bg-black" : "bg-blue-600"
                      }`}
                    >
                      {post.platform === "X" ? (
                        <svg
                          className="w-4 h-4 text-white"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                      ) : (
                        <svg
                          className="w-4 h-4 text-white"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                        </svg>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 line-clamp-2">
                        {post.content}
                      </p>

                      <div className="flex items-center gap-4 mt-2">
                        <span
                          className={`text-xs px-2 py-1 ${
                            post.status === "published"
                              ? "bg-green-100 text-green-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {post.status === "published"
                            ? "Published"
                            : `Scheduled: ${post.time ?? "—"}`}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/dashboard/queue?post=${post.id}`}
                      className="text-xs font-medium text-purple-600 hover:text-purple-700"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="bg-white p-6 border border-gray-200">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Autopilot
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    {autopilotOn
                      ? "PostPilot is generating & scheduling automatically."
                      : "Autopilot is paused. Posts won't publish automatically."}
                  </p>
                  <p className="text-xs text-gray-500 mt-2">
                    Next run: {stats.nextPost}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={toggleAutopilot}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium transition-colors ${
                    autopilotOn
                      ? "bg-green-50 text-green-700 hover:bg-green-100"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {autopilotOn ? (
                    <>
                      <PauseCircle className="w-4 h-4" /> Pause
                    </>
                  ) : (
                    <>
                      <PlayCircle className="w-4 h-4" /> Resume
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-500 to-purple-700 p-6 text-white">
              <Brain className="w-8 h-8 mb-4 opacity-90" />
              <h3 className="text-lg font-semibold mb-2">Your Voice Profile</h3>
              <p className="text-sm text-purple-100 mb-4">
                AI is trained on your style and ready to generate content
              </p>
              <Link
                href="/dashboard/style-guide"
                className="w-full px-4 py-2 bg-white text-purple-700 font-medium hover:bg-purple-50 transition-colors flex items-center justify-center gap-2"
              >
                <Settings className="w-4 h-4" />
                Edit Profile
              </Link>
            </div>

            <div className="bg-white p-6 border border-gray-200">
              <Zap className="w-8 h-8 text-yellow-500 mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Quick Actions
              </h3>
              <div className="space-y-2">
                <Link
                aria-
                  href="/dashboard/queue"
                  className="block w-full text-left px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-sm font-medium text-gray-700"
                >
                  Generate 5 Posts
                </Link>
                {/* <Link
                  href="/dashboard/analytics"
                  className="block w-full text-left px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-sm font-medium text-gray-700"
                >
                  View Analytics
                </Link> */}
                <Link
                  href="/dashboard/integrations"
                  className="block w-full text-left px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-sm font-medium text-gray-700"
                >
                  Connect Accounts
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-blue-50 to-purple-50 p-8 border border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Running low on posts?
              </h3>
              <p className="text-gray-60 text-sm">
                You have {stats.queuedPosts} posts in queue. Generate more to
                keep your schedule full.
              </p>
            </div>
            <Link
              href="/dashboard/generate?count=10"
              className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-medium transition-all flex items-center justify-center gap-2 shadow-lg whitespace-nowrap"
            >
              <Zap className="w-5 h-5" />
              Generate 10 Posts
            </Link>
          </div>
        </div>
      </div>
    </GSAPTransition>
  );
}
