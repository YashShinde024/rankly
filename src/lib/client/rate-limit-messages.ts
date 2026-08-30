"use client";

/**
 * Rate-limit copy mapping for /api/audit 429 responses.
 *
 * The API returns a structured reason ({ error: "RATE_LIMITED", limitType,
 * retryAfter }) so the UI never guesses which window rejected. This module is
 * the single source of truth for user-facing copy and for rendering the
 * server-provided Retry-After value.
 */

export type AuditLimitType =
  | "uid-hourly" // authenticated user's 5/hour UID window
  | "ip-hourly" // per-IP hourly window (auth 10/hr, guest 2/hr)
  | "audit-pacing" // 1 audit / 2 minutes (uid and ip variants)
  | "guest-daily"; // guest free-audit daily window

/**
 * Formats a server-provided retryAfter (seconds) as a compact duration.
 * Clamps negative/zero input to "0s". Never invents timing — the value comes
 * straight from the 429 response.
 */
export function formatRetryAfter(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  if (!s) return "0s";
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${s}s`;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

/**
 * Builds the user-facing error message for a 429.
 *
 *  - uid-hourly  → hourly UID copy
 *  - ip-hourly   → network copy
 *  - audit-pacing → 2-minute pacing copy + real remaining time
 *  - unknown/missing limitType → honest generic copy that never claims a
 *    specific "5 audits per hour" quota it cannot confirm.
 */
export function buildRateLimitMessage(
  limitType: string | undefined,
  retryAfter?: number
): string {
  const retrySuffix =
    typeof retryAfter === "number" && retryAfter > 0
      ? ` Try again in ${formatRetryAfter(retryAfter)}.`
      : "";

  switch (limitType) {
    case "uid-hourly":
      return "You've reached your hourly audit limit. Please try again later." + retrySuffix;
    case "ip-hourly":
      return "Too many audit requests from this network. Please try again later." + retrySuffix;
    case "audit-pacing":
      return "Please wait about 2 minutes before starting another audit." + retrySuffix;
    case "guest-daily":
      return "You've reached your free-audit limit for today. Please try again later." + retrySuffix;
    default:
      return "You've reached the current audit limit. Please try again later." + retrySuffix;
  }
}