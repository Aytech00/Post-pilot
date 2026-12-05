/** @format */
import OpenAI from "openai";
import { AppError } from "../errors/AppError";

export type Platform = "X" | "LinkedIn";

export type GenerateInput = {
  count: number;
  platforms: Platform[];
  styleGuide: {
    tone: string;
    topics: string[];
    examples: string[];
    customInstructions?: string;
  };
  ai: {
    apiKey: string; // decrypted
    model: string; // e.g. "gpt-4o-mini"
    baseUrl?: string | null; // optional OpenAI-compatible endpoint
  };
};

export type GeneratedPost = {
  platform: Platform;
  content: string;
};

// Untrusted shape of each post as returned by the model, before validation.
type RawPost = { platform?: unknown; content?: unknown };

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

function safeJsonParse(raw: string) {
  // handles stray whitespace
  const trimmed = raw.trim();

  // common case: raw JSON
  try {
    return JSON.parse(trimmed);
  } catch {
    // fallback: attempt to extract the first {...} block
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      const slice = trimmed.slice(start, end + 1);
      return JSON.parse(slice);
    }
    throw new Error("AI returned non-JSON output");
  }
}

function enforcePlatformRules(p: GeneratedPost): GeneratedPost {
  if (p.platform === "X") {
    // hard limit (naive char count)
    const content =
      p.content.length > 280 ? p.content.slice(0, 277) + "..." : p.content;
    return { ...p, content };
  }
  return p;
}

export async function generatePostsWithAI(
  input: GenerateInput
): Promise<GeneratedPost[]> {
  const count = clamp(input.count, 1, 20);
  const platforms = input.platforms;

  const client = new OpenAI({
    apiKey: input.ai.apiKey,
    baseURL: input.ai.baseUrl || undefined,
  });

  const schemaHint = `
Return ONLY valid JSON (no markdown, no backticks) with this exact shape:
{
  "posts": [
    { "platform": "X" | "LinkedIn", "content": "string" }
  ]
}

Rules:
- Generate exactly ${count} posts total.
- Choose platform ONLY from: ${platforms.join(", ")}.
- For platform "X": max 280 characters.
- For "LinkedIn": 1–3 short paragraphs, professional tone, optional bullets.
- Match the user's writing style based on examples (voice, rhythm, structure).
- Avoid repeating topics and phrasing across posts.
`;

  const system = `You are PostPilot, an expert social content writer who strictly follows output format instructions.`;

  const user = `
STYLE GUIDE
Tone: ${input.styleGuide.tone}
Topics: ${input.styleGuide.topics.join(", ")}
Custom instructions: ${input.styleGuide.customInstructions ?? "(none)"}

WRITING EXAMPLES (imitate voice, rhythm, phrasing):
${input.styleGuide.examples
  .filter(Boolean)
  .map((e, i) => `${i + 1}. ${e}`)
  .join("\n")}

TASK
Generate ${count} ready-to-post drafts tailored to the platforms.

${schemaHint}
`;
  let resp: any;

  try {
    resp = await client.responses.create({
      model: input.ai.model,
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
  } catch (err: any) {
    const status = err?.status ?? err?.response?.status;
    const code = err?.code ?? err?.error?.code ?? err?.error?.type;

    // OpenAI "insufficient_quota" usually comes as 429
    if (status === 429 || code === "insufficient_quota") {
      throw new AppError(
        "You’ve hit your OpenAI quota. Add billing/credits to your OpenAI account, then try again.",
        402, // Payment Required (nice UX)
        "insufficient_quota"
      );
    }

    if (status === 401) {
      throw new AppError(
        "Invalid API key. Please update your AI Config and try again.",
        401,
        "invalid_api_key"
      );
    }

    throw new AppError(
      "AI generation failed. Please try again.",
      status ?? 500,
      code ?? "openai_error"
    );
  }


  const raw = String((resp as any).output_text ?? "").trim();
  if (!raw) throw new Error("AI returned empty output");

  const parsed = safeJsonParse(raw);
  const posts: RawPost[] = Array.isArray(parsed?.posts) ? parsed.posts : [];

  const out: GeneratedPost[] = posts
    .filter((p): p is RawPost & { platform: Platform } =>
      (platforms as readonly unknown[]).includes(p?.platform)
    )
    .map((p) => ({
      platform: p.platform,
      content: String(p.content ?? "").trim(),
    }))
    .filter((p) => p.content.length > 0)
    .slice(0, count)
    .map(enforcePlatformRules);

  if (out.length === 0) {
    throw new Error("AI returned no valid posts");
  }

  return out;
}
