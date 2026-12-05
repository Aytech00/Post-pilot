/** @format */

// Single source of truth for per-platform post length limits.
// Used by the queue API routes and the calendar UI.
export const POST_MAX_LENGTH = {
  X: 280,
  LinkedIn: 3000,
} as const;
