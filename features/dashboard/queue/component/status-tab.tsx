/** @format */
import React from "react";
import type { PostStatus } from "./queue-client";
import { Calendar, CheckCircle2, AlertTriangle, Sparkles } from "lucide-react";

export const STATUS_TABS: Array<{
  key: PostStatus;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "draft", label: "Drafts", icon: <Sparkles className="w-4 h-4" /> },
  {
    key: "scheduled",
    label: "Scheduled",
    icon: <Calendar className="w-4 h-4" />,
  },
  {
    key: "published",
    label: "Published",
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  {
    key: "failed",
    label: "Failed",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
];
