/** @format */
"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Sparkles,
  Wand2,
  Pencil,
  Trash2,
  Send,
  X,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { autoScheduleQueue, deleteQueue, fetchQueue, generateQueue, patchQueue } from "../services/queue";
import CustomButton from "@/shared/ui/custom/custom-btn";
import EmptyState from "./emptystate";
import { STATUS_TABS } from "./status-tab";
import Drawer from "./drawer";

export type Platform = "X" | "LinkedIn";
export type PostStatus = "draft" | "scheduled" | "published" | "failed";

export type QueuePost = {
  id: string;
  platform: Platform;
  status: PostStatus;
  content: string;

  createdAt: string;
  scheduledFor?: string;
  publishedAt?: string;

  error?: string;
};

type Props = {
  initialPosts: QueuePost[];
  initialCounts: Record<PostStatus, number>;
};



function formatDateTime(iso?: string) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return "—";
  }
}

function platformBadge(platform: Platform) {
  return platform === "X" ? "bg-black text-white" : "bg-blue-600 text-white";
}

function statusPill(status: PostStatus) {
  switch (status) {
    case "draft":
      return "bg-gray-100 text-gray-700";
    case "scheduled":
      return "bg-yellow-100 text-yellow-800";
    case "published":
      return "bg-green-100 text-green-800";
    case "failed":
      return "bg-red-100 text-red-800";
  }
}

export default function QueueClient({ initialPosts, initialCounts }: Props) {
  const [tab, setTab] = useState<PostStatus>("draft");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<"all" | Platform>("all");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  const [posts, setPosts] = useState<QueuePost[]>(initialPosts);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{
    type: "error" | "success";
    msg: string;
  } | null>(null);

  const refresh = async () => {
    const data = await fetchQueue();
    setPosts(data.posts);
  };

  const [openId, setOpenId] = useState<string | null>(null);
  const openPost = useMemo(
    () => posts.find((p) => p.id === openId) ?? null,
    [openId, posts]
  );
  const [draftContent, setDraftContent] = useState("");

 
const approvePost = async (id: string) => {
  try {
    setBusy(true);
    setBanner(null);
    await patchQueue(id, { op: "approve" });
    await refresh();
  } catch (e: any) {
    setBanner({ type: "error", msg: e?.message ?? "Approve failed" });
  } finally {
    setBusy(false);
  }
};


  const counts = useMemo(() => {
    // recompute from posts so UI stays consistent after actions
    const c = { draft: 0, scheduled: 0, published: 0, failed: 0 } as Record<
      PostStatus,

      number
    >;
    for (const p of posts) c[p.status] += 1;
    // fallback to server counts if needed:
    return { ...initialCounts, ...c };
  }, [posts, initialCounts]);

  const filtered = useMemo(() => {
    const list = posts
      .filter((p) => p.status === tab)
      .filter((p) => (platform === "all" ? true : p.platform === platform))
      .filter((p) =>
        p.content.toLowerCase().includes(query.toLowerCase().trim())
      );

    list.sort((a, b) => {
      const da = new Date(a.createdAt).getTime();
      const db = new Date(b.createdAt).getTime();
      return sort === "newest" ? db - da : da - db;
    });

    return list;
  }, [posts, tab, platform, query, sort]);

  const openDrawer = (id: string) => {
    const p = posts.find((x) => x.id === id);
    setOpenId(id);
    setDraftContent(p?.content ?? "");
  };

  const closeDrawer = () => {
    setOpenId(null);
    setDraftContent("");
  };

  

const markScheduled = async (id: string) => {
  try {
    setBusy(true);
    setBanner(null);
    const scheduledFor = new Date(Date.now() + 7200_000).toISOString();
    await patchQueue(id, { op: "schedule", scheduledFor });
    await refresh();
  } catch (e: any) {
    setBanner({ type: "error", msg: e?.message ?? "Schedule failed" });
  } finally {
    setBusy(false);
  }
};


 const saveEdits = async () => {
  if (!openPost) return;
  try {
    setBusy(true);
    setBanner(null);
    await patchQueue(openPost.id, { op: "edit", content: draftContent });
    await refresh();
    closeDrawer();
  } catch (e: any) {
    setBanner({ type: "error", msg: e?.message ?? "Save failed" });
  } finally {
    setBusy(false);
  }
};


const regenerate = async (id: string) => {
  try {
    setBusy(true);
    setBanner(null);
    await patchQueue(id, { op: "regenerate" });
    await refresh();
  } catch (e: any) {
    setBanner({ type: "error", msg: e?.message ?? "Regenerate failed" });
  } finally {
    setBusy(false);
  }
};


const removePost = async (id: string) => {
  try {
    setBusy(true);
    setBanner(null);
    await deleteQueue(id);
    await refresh();
    if (openId === id) closeDrawer();
  } catch (e: any) {
    setBanner({ type: "error", msg: e?.message ?? "Delete failed" });
  } finally {
    setBusy(false);
  }
};


  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="bg-white border border-gray-200  p-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STATUS_TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-3 h-12 cursor-pointer rounded-md text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  active
                    ? "bg-purple-600 text-white shadow-sm"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                <span
                  className={`ml-1 text-xs px-2 py-0.5 rounded-full ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-gray-700 border border-gray-200"
                  }`}
                >
                  {counts[t.key]}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          className={`border p-3 text-sm ${
            banner.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-green-200 bg-green-50 text-green-800"
          }`}
        >
          {banner.msg}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-md p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search posts..."
                className="w-full pl-9 pr-3 py-2.5 rounded-none bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              />
            </div>

            {/* Platform filter */}
            <div className="relative w-full sm:w-48">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as any)}
                className="w-full appearance-none px-3 py-2.5 rounded-none bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              >
                <option value="all">All platforms</option>
                <option value="X">X</option>
                <option value="LinkedIn">LinkedIn</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Sort */}
            <div className="relative w-full sm:w-48">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as any)}
                className="w-full appearance-none px-3 py-2.5 rounded-none bg-gray-50 border border-gray-200 focus:border-purple-500 focus:outline-none text-sm"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <CustomButton
              type="button"
              disabled={busy}
              onClick={async () => {
                try {
                  setBusy(true);
                  setBanner(null);
                  await generateQueue(5);
                  await refresh();
                  setBanner({ type: "success", msg: "Generated 5 drafts." });
                } catch (e: any) {
                   setBanner({ type: "error", msg: e.message });

                } finally {
                  setBusy(false);
                }
              }}
              className="px-4 py-2.5 disabled:text-black rounded-md h-10 text-white cur text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              <Wand2 className="w-4 h-4" />
              {busy ? "Working..." : "Generate"}
            </CustomButton>
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 ">
        {filtered.length === 0 ? (
          <EmptyState status={tab} />
        ) : (
          <div className="divide-y divide-gray-200">
            {filtered.map((p) => (
              <div key={p.id} className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
                  <div
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold w-fit ${platformBadge(
                      p.platform
                    )}`}
                  >
                    {p.platform}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-900 line-clamp-3">
                      {p.content}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      <span
                        className={`text-xs px-2 py-1 rounded-full ${statusPill(
                          p.status
                        )}`}
                      >
                        {p.status.toUpperCase()}
                      </span>

                      <span className="text-xs text-gray-500 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Created: {formatDateTime(p.createdAt)}
                      </span>

                      {p.status === "scheduled" && (
                        <span className="text-xs text-gray-500">
                          Scheduled: {formatDateTime(p.scheduledFor)}
                        </span>
                      )}

                      {p.status === "published" && (
                        <span className="text-xs text-gray-500">
                          Published: {formatDateTime(p.publishedAt)}
                        </span>
                      )}

                      {p.status === "failed" && p.error && (
                        <span className="text-xs text-red-700 bg-red-50 border border-red-200 px-2 py-1 rounded-full">
                          {p.error}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <CustomButton
                      type="button"
                      onClick={() => openDrawer(p.id)}
                      className="px-3 py-2  bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium inline-flex items-center gap-2"
                    >
                      <Pencil className="w-4 h-4" />
                      Edit
                    </CustomButton>

                    {(p.status === "draft" || p.status === "failed") && (
                      <CustomButton
                        type="button"
                        onClick={() => approvePost(p.id)}
                        className="px-3 py-2  bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium inline-flex items-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        Approve
                      </CustomButton>
                    )}

                    {p.status === "draft" && (
                      <Button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          try {
                            setBusy(true);
                            setBanner(null);
                            await autoScheduleQueue(7);
                            await refresh();
                            setBanner({
                              type: "success",
                              msg: "Auto-scheduled drafts for this week.",
                            });
                          } catch (e: any) {
                            setBanner({
                              type: "error",
                              msg: e?.message ?? "Auto-schedule failed",
                            });
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-4 py-2.5  bg-yellow-100 hover:bg-yellow-200 text-yellow-900 text-sm font-medium inline-flex items-center justify-center gap-2"
                      >
                        <Calendar className="w-4 h-4" />
                        Auto schedule
                      </Button>
                    )}

                    <button
                      type="button"
                      onClick={() => regenerate(p.id)}
                      className="px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium inline-flex items-center gap-2"
                    >
                      <Wand2 className="w-4 h-4" />
                      Regenerate
                    </button>

                    <button
                      type="button"
                      onClick={() => removePost(p.id)}
                      className="px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {openPost && (
        <Drawer
          closeDrawer={closeDrawer}
          openPost={openPost}
          draftContent={draftContent}
          setDraftContent={setDraftContent}
          saveEdits={saveEdits}
          regenerate={regenerate}
          approvePost={approvePost}
        />
      )}
    </div>
  );
}
