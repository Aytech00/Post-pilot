/** @format */
"use client";

import React from "react";
import { CheckCircle2, Wand2, X } from "lucide-react";
import type { QueuePost } from "./queue-client"; // adjust path if needed

type Props = {
  closeDrawer: () => void;
  openPost: QueuePost;
  draftContent: string;
  setDraftContent: (value: string) => void;

  saveEdits: () => void;
  regenerate: (id: string) => void;
  approvePost: (id: string) => void;
};

export default function Drawer({
  closeDrawer,
  openPost,
  draftContent,
  regenerate,
  setDraftContent,
  saveEdits,
  approvePost,
}: Props) {
  return (
    <div className="fixed inset-0 z-50">
      {/* backdrop */}
      <button
        type="button"
        onClick={closeDrawer}
        className="absolute inset-0 bg-black/30"
        aria-label="Close"
      />

      <div className="absolute right-0 top-0 h-full w-full sm:w-[520px] bg-white border-l border-gray-200 shadow-xl p-5 sm:p-6 overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Edit Post</h3>
            <p className="text-sm text-gray-600 mt-1">
              {openPost.platform} • {openPost.status.toUpperCase()}
            </p>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            className="p-2 rounded-lg hover:bg-gray-100"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={10}
              className="w-full bg-transparent focus:outline-none resize-none text-sm text-gray-900"
            />
          </div>

          {openPost.status === "failed" && openPost.error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold mb-1">Posting failed</p>
              <p>{openPost.error}</p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={saveEdits}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium"
            >
              Save changes
            </button>

            <button
              type="button"
              onClick={() => regenerate(openPost.id)}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium inline-flex items-center gap-2"
            >
              <Wand2 className="w-4 h-4" />
              Regenerate
            </button>

            {(openPost.status === "draft" || openPost.status === "failed") && (
              <button
                type="button"
                onClick={() => approvePost(openPost.id)}
                className="px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-medium inline-flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve
              </button>
            )}
          </div>

          <div className="text-xs text-gray-500">
            Tip: later this drawer can show character count, hashtags, and
            platform-specific previews.
          </div>
        </div>
      </div>
    </div>
  );
}
