import { NextRequest, NextResponse } from "next/server";
import {
  getAdminDb,
  isProductionDeployment,
} from "@/lib/firebase/admin";
import { ensureUserProfile, FirestoreUnavailableError, getUserProfileSubset } from "@/lib/firebase/firestore-repo";
import { requireActiveUser } from "@/lib/account/guard";

export const dynamic = "force-dynamic";

/**
 * GET /api/me/profile
 * Returns the signed-in user's own profile subset (nickname, onboarding state).
 * Used by the client to route authed users into/resume onboarding.
 *
 * GUARD: requireActiveUser rejects deactivated/deleting accounts with a STABLE
 * application error (403 ACCOUNT_DEACTIVATED). The client's auth provider
 * interprets that error code, synthesizes a deactivated profile state, and
 * routes the user into the reactivation flow — no privileged data is ever
 * served while the workspace is disabled.
 */
export async function GET(req: NextRequest) {
  const auth = await requireActiveUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;
  // Production: Firestore must be available — a null profile here would be a
  // silent failure masquerading as an empty workspace.
  if (isProductionDeployment() && !getAdminDb()) {
    console.error("[GET /api/me/profile] Production deployment without Firestore configuration.");
    return NextResponse.json(
      {
        success: false,
        error: "FIRESTORE_NOT_CONFIGURED",
        message: "Rankly's profile storage isn't configured on this deployment. Please try again shortly.",
      },
      { status: 503 }
    );
  }

  try {
    let profile = await getUserProfileSubset(uid);
    if (!profile) {
      // First sync may not have run yet — create then read back.
      await ensureProfileFor(auth.ctx);
      profile = await getUserProfileSubset(uid);
    }
    if (!profile) {
      // Even the fallback create didn't yield a document — never return a
      // silent empty profile masquerading as success.
      console.error(`[GET /api/me/profile] users/${uid} missing after fallback create.`);
      return NextResponse.json(
        { success: false, error: "PROFILE_NOT_FOUND", message: "Couldn't load your profile right now." },
        { status: 500 }
      );
    }
    return NextResponse.json({ success: true, profile }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      console.error("[GET /api/me/profile] Firestore unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIRESTORE_UNAVAILABLE",
          message: "Your profile is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    console.error("[GET /api/me/profile] Failed:", err);
    return NextResponse.json(
      { success: false, error: "FIRESTORE_ERROR", message: "Couldn't load your profile right now." },
      { status: 500 }
    );
  }
}


async function ensureProfileFor(ctx: {
  uid: string;
  name: string | null;
  email: string | null;
  picture: string | null;
  provider: string;
}) {
  const { ensureUserProfile } = await import("@/lib/firebase/firestore-repo");
  await ensureUserProfile({
    uid: ctx.uid,
    displayName: ctx.name,
    email: ctx.email,
    photoURL: ctx.picture,
    provider: ctx.provider,
  });
}
