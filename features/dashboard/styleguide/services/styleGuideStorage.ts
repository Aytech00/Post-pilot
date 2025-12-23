/** @format */
import type { StyleGuideData } from "../types/StyleGuide";

export async function saveStyleGuideApi(data: StyleGuideData) {
  const res = await fetch("/api/style-guide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(json?.message ?? "Failed to save style guide");
  }

  return json;
}
