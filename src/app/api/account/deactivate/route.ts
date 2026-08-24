import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import {
  checkRecentAuth,
  enforceActionRateLimit,
  requireVerifiedUser,
  RECENT_AUTH_RELAXED_MS,
} from "@/lib/account/guard";
import { deactivateAccount } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/deactivate
 *
 * Reversibly hides the caller's Rankly workspace. Identity comes exclusively
 * from the verified Firebase ID token; recent authentication is enforced via
 * the token's auth_time claim; the action is distributed-rate-limited and
 * idempotent (deactivating an already-deactivated account succeeds without
 * side effects). Reports are NOT deleted — retention policy is untouched.
 */
export async function POST(req: NextRequest) {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;

  const stale = checkRecentAuth(auth.ctx, RECENT_AUTH_RELAXED_MS);
  if (stale) return stale;

  const limited = await enforceActionRateLimit("acct-deactivate", uid, 3, 60 * 60 * 1000);
  if (limited) return limited;

  // Body is irrelevant (identity/status are server-derived) but must be a
  // small JSON object, consistent with every other authenticated endpoint.
  const body = await readJsonBody(req, { maxBytes: 2 * 1024 });
  if (!body.ok) {
    return NextResponse.json(
      { success: false, error: body.error, message: body.message },
      { status: body.status }
    );
  }

  try {
    const result = await deactivateAccount(uid);
    console.log(`[account] deactivate uid=<redacted> changed=${result.changed}`);
    return NextResponse.json(
      {
        success: true,
        accountStatus: "deactivated",
        alreadyDeactivated: !result.changed,
      },
      { status: 200 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ACCOUNT_NOT_FOUND")) {
      // No profile document — nothing to deactivate; treat as satisfied.
      return NextResponse.json({ success: true, accountStatus: "deactivated", alreadyDeactivated: true }, { status: 200 });
    }
    console.error("[POST /api/account/deactivate] Failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { success: false, error: "DEACTIVATE_FAILED", message: "Couldn't deactivate your account right now. Please try again." },
      { status: 500 }
    );
  }
}
