/** @format */

export const REQUEST_TIMEOUT_MS = 15_000;

export async function readJson(res: Response): Promise<any | null> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function truncate(s: string, max = 200) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// Seconds until the provider says we can retry, from Retry-After or X's
// x-rate-limit-reset (epoch seconds). Undefined when not provided.
export function retryAfterSeconds(
  res: Response,
  now: Date
): number | undefined {
  const ra = res.headers.get("retry-after");
  if (ra && /^\d+$/.test(ra)) return Number(ra);

  const reset = res.headers.get("x-rate-limit-reset");
  if (reset && /^\d+$/.test(reset)) {
    return Math.max(0, Number(reset) - Math.floor(now.getTime() / 1000));
  }
  return undefined;
}
