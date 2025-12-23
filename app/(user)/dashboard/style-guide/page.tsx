/** @format */
"use client";

import React, { useEffect, useState } from "react";
import StyleGuideForm, {
  StyleGuideData,
} from "@/features/dashboard/styleguide/component/forms/styleguideform";

export default function DashboardStyleGuidePage() {
  const [initial, setInitial] = useState<Partial<StyleGuideData>>({});

  useEffect(() => {
    // UI-first: load from localStorage (swap with API later)
    const raw = localStorage.getItem("postpilot_style_guide");
    if (raw) {
      try {
        setInitial(JSON.parse(raw));
      } catch {
        // ignore parse errors
      }
    }
  }, []);

  const handleSubmit = async (data: StyleGuideData) => {
    localStorage.setItem("postpilot_style_guide", JSON.stringify(data));
    // you can add a toast later
    alert("Saved!");
  };

  return (
    <StyleGuideForm mode="edit" initialData={initial} onSubmit={handleSubmit} />
  );
}
