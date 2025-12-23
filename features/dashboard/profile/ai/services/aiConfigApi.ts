/** @format */

export type AiProvider = "openai";

export type AiConfigPublic = {
  provider: AiProvider;
  model: string;
  baseUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SaveAiConfigInput = {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
};

async function parseJsonSafe(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function getAiConfig() {
  const res = await fetch("/api/ai-config", { cache: "no-store" });
  const json = await parseJsonSafe(res);

  if (!res.ok) {
    throw new Error(json?.message ?? "Failed to load AI config");
  }

  return json as { ok: true; config: AiConfigPublic | null };
}

export async function saveAiConfig(input: SaveAiConfigInput) {
  const res = await fetch("/api/ai-config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const json = await parseJsonSafe(res);

  if (!res.ok) {
    throw new Error(json?.message ?? "Failed to save AI config");
  }

  return json as { ok: true };
}

// export async function testAiConfig() {
//   const res = await fetch("/api/ai-config/test", {
//     method: "POST",
//     cache: "no-store",
//   });

//   const json = await parseJsonSafe(res);

//   if (!res.ok) {
//     throw new Error(json?.message ?? "Connection test failed");
//   }

//   return json as { ok: true; message: string; sample?: string };
// }
