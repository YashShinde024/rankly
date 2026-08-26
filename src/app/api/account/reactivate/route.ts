import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import {
  checkRecentAuth,
  enforceActionRateLimit,
  requireVerifiedUser,
  RECENT_AUTH_RELAXED_MS,
} from "@/lib/account/guard";
import { reactivateAccount } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/reactivate
 *
 * Restores a deactivated account to active. A fresh sign-in satisfies the
 * recent-authentication requirement (auth_time is current), so users coming
 * through the recovery screen qualify without extra prompts; stale sessions
 * receive REAUTH_REQUIRED. Reactivation NEVER recreates a profile and never
 * touches user data — it flips one server-managed field, idempotently.
 */
export async function POST(req: NextRequest) {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;

  const stale = checkRecentAuth(auth.ctx, RECENT_AUTH_RELAXED_MS);
  if (stale) return stale;

  const limited = await enforceActionRateLimit("acct-reactivate", uid, 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJsonBody(req, { maxBytes: 2 * 1024 });
  if (!body.ok) {
    return NextResponse.json(
      { success: false, error: body.error, message: body.message },
      { status: body.status }
    );
  }

  try {
    const result = await reactivateAccount(uid);
    console.log(`[account] reactivate uid=<redacted> changed=${result.changed}`);
    return NextResponse.json(
      {
        success: true,
        accountStatus: "active",
        alreadyActive: !result.changed,
      },
      { status: 200 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ACCOUNT_NOT_FOUND")) {
      return NextResponse.json(
        { success: false, error: "ACCOUNT_NOT_FOUND", message: "No Rankly profile was found for this sign-in." },
        { status: 400 }
      );
    }
    if (msg.includes("ACCOUNT_DELETING")) {
      return NextResponse.json(
        { success: false, error: "ACCOUNT_DELETING", message: "This account is being deleted and cannot be reactivated." },
        { status: 409 }
      );
    }
    console.error("[POST /api/account/reactivate] Failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { success: false, error: "REACTIVATE_FAILED", message: "Couldn't restore your workspace right now. Please try again." },
      { status: 500 }
    );
  }
}
