import "server-only";

import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import { consumeRateLimit } from "@/lib/firebase/firestore-repo";

/**
 * Shared guards for the destructive account-lifecycle endpoints.
 *
 * Identity is ALWAYS the verified Firebase ID token UID — request bodies are
 * never consulted for identity or status. Recent authentication is enforced
 * SERVER-SIDE via the verified token's auth_time claim (a client flag such as
 * `confirmed: true` proves nothing). Destructive actions are rate-limited by
 * the same distributed, server-authoritative limiter used across Rankly.
 */

/** Maximum age of the last login for irreversible/high-risk actions. */
export const RECENT_AUTH_STRICT_MS = 15 * 60 * 1000; // 15 minutes
/** Slightly relaxed window for reversible/reactivation flows. */
export const RECENT_AUTH_RELAXED_MS = 60 * 60 * 1000; // 1 hour

function jsonError(status: number, error: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ success: false, error, message, ...extra }, { status });
}

/**
 * Verifies the Bearer token. Returns the AuthContext, or a ready-to-return
 * NextResponse for 401 / 503 outcomes.
 */
export async function requireVerifiedUser(
  req: NextRequest
): Promise<{ ctx: AuthContext } | { res: NextResponse }> {
  let ctx: AuthContext | null;
  try {
    ctx = await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      console.error("[account] Admin unavailable:", err.message);
      return {
        res: jsonError(
          503,
          "FIREBASE_ADMIN_UNAVAILABLE",
          "Rankly's authentication service is temporarily unavailable."
        ),
      };
    }
    throw err;
  }
  if (!ctx) {
    return { res: jsonError(401, "UNAUTHENTICATED", "Sign in to manage your account.") };
  }
  return { ctx };
}

/**
 * Server-side recent-login enforcement using the VERIFIED token's auth_time.
 * Stale sessions must re-authenticate first (fresh sign-in or provider
 * reauthentication); this can never be satisfied by client-supplied data.
 */
export function checkRecentAuth(ctx: AuthContext, maxAgeMs: number): NextResponse | null {
  const ageMs = Date.now() - (ctx.authTime || 0);
  if (ctx.authTime > 0 && ageMs <= maxAgeMs) return null;
  return jsonError(403, "REAUTH_REQUIRED", "For security, please sign in again before continuing.", {
    stage: "REAUTH_REQUIRED",
  });
}

/**
 * Distributed rate limiting for destructive actions. FAILS CLOSED (503) when
 * the limiter infrastructure itself is unavailable — destructive endpoints
 * never run unprotected.
 */
export async function enforceActionRateLimit(
  action: string,
  uid: string,
  maxPerWindow: number,
  windowMs: number
): Promise<NextResponse | null> {
  const result = await consumeRateLimit(`${action}:${uid}`, maxPerWindow, windowMs);
  if (result === null) {
    console.error(`[account] Rate limiter unavailable for ${action} — failing closed.`);
    return jsonError(503, "RATE_LIMITER_UNAVAILABLE", "Rankly can't process this right now. Please try again shortly.");
  }
  if (!result.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "RATE_LIMITED",
        message: "Too many attempts. Please wait before trying again.",
        retryAfter: result.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } }
    );
  }
  return null;
}
