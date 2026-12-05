/** @format */

// Timezone helpers built on Intl (no dependencies).
//
// Model: the database stores absolute instants (timestamptz). A user's IANA
// timezone (posting_settings.timezone) decides which *wall-clock* time and
// *calendar day* an instant corresponds to. Everything below converts between
// the two, using the tz database's rules, so DST is handled automatically.

export const DEFAULT_TIME_ZONE = "UTC";

export type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number;
  second: number;
};

const dtfCache = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Invalid/missing names fall back to UTC instead of throwing.
export function resolveTimeZone(tz: unknown): string {
  return isValidTimeZone(tz) ? tz : DEFAULT_TIME_ZONE;
}

function getDtf(tz: string) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    dtfCache.set(tz, f);
  }
  return f;
}

// Wall-clock fields of an instant, as seen in `tz`.
export function getZonedParts(date: Date, tz: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of getDtf(resolveTimeZone(tz)).formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour % 24,
    minute: out.minute,
    second: out.second,
  };
}

// (wall-clock time in tz) minus (the instant itself), in ms, at that instant.
function offsetMs(instantMs: number, tz: string) {
  const p = getZonedParts(new Date(instantMs), tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

// Wall-clock time in `tz` -> the instant. DST-aware:
//  - ambiguous time (clocks go back): the first occurrence is used
//  - non-existent time (clocks go forward): moves forward by the gap
export function zonedTimeToUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  tzIn: string
): Date {
  const tz = resolveTimeZone(tzIn);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const o1 = offsetMs(guess, tz);
  let utc = guess - o1;
  const o2 = offsetMs(utc, tz);
  if (o2 !== o1) {
    utc = guess - o2;
    // gap case: re-check so we land on a valid instant
    const o3 = offsetMs(utc, tz);
    if (o3 !== o2) utc = guess - Math.min(o2, o3);
  }
  return new Date(utc);
}

// A "calendar day" is represented as a Date at 00:00 UTC whose *UTC* fields
// are the y/m/d. It is a label for a date, never an instant. Use the UTC
// getters / setUTC* on it.
export function dayOf(date: Date, tz: string): Date {
  const p = getZonedParts(date, tz);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

export function dayKey(day: Date): string {
  return day.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function addDaysToDay(day: Date, n: number): Date {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + n));
}

// "YYYY-MM-DDTHH:mm" (datetime-local value) of an instant, in tz.
export function toZonedInputValue(date: Date, tz: string): string {
  const p = getZonedParts(date, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// Inverse of toZonedInputValue: a datetime-local value, read as tz wall time.
export function fromZonedInputValue(value: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return zonedTimeToUtc(y, mo, d, h, mi, tz);
}
