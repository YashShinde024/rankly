import "server-only";

import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import {
  consumeRateLimit,
  getAccountStatus,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

/**
 * Shared guards for the destructive account-lifecycle endpoints.
 *
 * Identity is ALWAYS the verified Firebase ID token UID — request bodies are
 * never consulted for identity or status. Recent authentication is enforced
 * SERVER-SIDE via the verified token's auth_time claim (a client flag such as
 * `confirmed: true` proves nothing). Destructive actions are rate-limited by
 * the same distributed, server-authoritative limiter used across Rankly.
 */

import type { AccountStatus } from "@/lib/firebase/firestore-repo";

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
 * Status-only enforcement, reusable inside flows where authentication is
 * already resolved or optional (e.g. /api/audit, which also serves guests).
 * Returns null when the account may proceed.
 */
export async function enforceActiveStatus(
  uid: string,
  opts?: { allowDeleting?: boolean; allowMissing?: boolean }
): Promise<NextResponse | null> {
  try {
    const status: AccountStatus | null = await getAccountStatus(uid);
    if (status === null) {
      // No profile document exists yet. The sync route may proceed (it is
      // what creates profiles); every other product API fails safe.
      if (opts?.allowMissing) return null;
      return jsonError(
        404,
        "PROFILE_NOT_FOUND",
        "Your Rankly workspace isn't initialized yet. Please sign in again."
      );
    }
    if (status === "deactivated") {
      return jsonError(
        403,
        "ACCOUNT_DEACTIVATED",
        "This Rankly workspace is deactivated. Reactivate your account to continue.",
        { stage: "ACCOUNT_DEACTIVATED", accountStatus: "deactivated" }
      );
    }
    if (status === "deleting" && !opts?.allowDeleting) {
      return jsonError(403, "ACCOUNT_DELETING", "This account is being deleted.", {
        stage: "ACCOUNT_DELETING",
        accountStatus: "deleting",
      });
    }
    return null;
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      console.error("[account] Status check failed (Firestore unavailable):", err.message);
      return jsonError(
        503,
        "FIRESTORE_UNAVAILABLE",
        "Rankly can't verify your workspace right now. Please try again shortly."
      );
    }
    throw err;
  }
}

/**
 * THE single server-side account-status guard for authenticated PRODUCT APIs.
 *
 *   verified token → load users/{uid} → accountStatus must be "active".
 *
 *   · deactivated      → 403 ACCOUNT_DEACTIVATED (stable application error)
 *   · deleting         → 403 ACCOUNT_DELETING (deletion in progress)
 *   · missing profile  → 404 PROFILE_NOT_FOUND (safe failure; never a bypass)
 *   · Firestore down   → 503 FIRESTORE_UNAVAILABLE (fail closed — an outage
 *                        must never silently disable lifecycle enforcement)
 *
 * Deliberately NOT applied to /api/account/deactivate|reactivate|delete:
 * those routes exist to manage and recover lifecycle state itself. Every
 * other authenticated product route MUST go through this guard instead of
 * duplicating status checks inline.
 */
export async function requireActiveUser(
  req: NextRequest,
  opts?: { allowMissing?: boolean }
): Promise<{ ctx: AuthContext } | { res: NextResponse }> {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth;

  const blocked = await enforceActiveStatus(auth.ctx.uid, opts);
  if (blocked) return { res: blocked };
  return { ctx: auth.ctx };
}

/**
 * Enforces that the authenticated user has verified their email address.
 * Returns 403 EMAIL_NOT_VERIFIED when emailVerified is false.
 * Google and federated providers supply email_verified=true from Firebase.
 */
export function enforceEmailVerified(ctx: AuthContext | null | undefined): NextResponse | null {
  if (!ctx || ctx.emailVerified) return null;
  return jsonError(
    403,
    "EMAIL_NOT_VERIFIED",
    "Please verify your email address to access this feature.",
    { stage: "EMAIL_NOT_VERIFIED", emailVerified: false }
  );
}

/**
 * Single server guard for verified product functionality:
 * 1. Bearer token valid
 * 2. Account active (not deactivated or deleting)
 * 3. Email verified
 */
export async function requireVerifiedEmailUser(
  req: NextRequest,
  opts?: { allowMissing?: boolean }
): Promise<{ ctx: AuthContext } | { res: NextResponse }> {
  const auth = await requireActiveUser(req, opts);
  if ("res" in auth) return auth;

  const blocked = enforceEmailVerified(auth.ctx);
  if (blocked) return { res: blocked };
  return { ctx: auth.ctx };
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
