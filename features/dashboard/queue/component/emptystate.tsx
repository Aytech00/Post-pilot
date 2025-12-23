/** @format */

import { AlertTriangle, Calendar, CheckCircle2, Sparkles } from "lucide-react";
import { PostStatus } from "./queue-client";

export default function EmptyState({ status }: { status: PostStatus }) {
  const config = {
    draft: {
      title: "No drafts yet",
      desc: "Generate posts to start filling your queue.",
      icon: <Sparkles className="w-10 h-10 text-gray-400 mx-auto mb-3" />,
    },
    scheduled: {
      title: "Nothing scheduled",
      desc: "Approve drafts or schedule posts to see them here.",
      icon: <Calendar className="w-10 h-10 text-gray-400 mx-auto mb-3" />,
    },
    published: {
      title: "No posts published yet",
      desc: "Once posts go live, they’ll appear here with engagement stats.",
      icon: <CheckCircle2 className="w-10 h-10 text-gray-400 mx-auto mb-3" />,
    },
    failed: {
      title: "No failed posts",
      desc: "If publishing errors happen, you’ll be able to fix them here.",
      icon: <AlertTriangle className="w-10 h-10 text-gray-400 mx-auto mb-3" />,
    },
  }[status];

  return (
    <div className="p-10 sm:p-12 text-center">
      {config.icon}
      <p className="text-gray-900 font-semibold">{config.title}</p>
      <p className="text-sm text-gray-500 mt-2">{config.desc}</p>
    </div>
  );
}
