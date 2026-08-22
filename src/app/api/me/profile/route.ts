import { NextRequest, NextResponse } from "next/server";
import { isAdminConfigured, verifyAuthToken } from "@/lib/firebase/admin";
import { getUserProfileSubset } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * GET /api/me/profile
 * Returns the signed-in user's own profile subset (nickname, onboarding state).
 * Used by the client to route authed users into/resume onboarding.
 */
export async function GET(req: NextRequest) {
  const authCtx = await verifyAuthToken(req.headers.get("authorization"));
  if (!isAdminConfigured()) {
    // Production misconfiguration: tokens cannot be verified at all. This is
    // NOT the caller's fault — fail loudly with a distinct server error.
    console.error("[auth] Firebase Admin not configured — cannot verify tokens.");
    return NextResponse.json(
      {
        success: false,
        error: "FIREBASE_ADMIN_NOT_CONFIGURED",
        message: "Rankly's authentication service isn't configured on this deployment.",
      },
      { status: 503 }
    );
  }

  if (!authCtx) {
    return NextResponse.json(
      { success: false, error: "UNAUTHENTICATED", message: "Sign in to view your profile." },
      { status: 401 }
    );
  }

  try {
    let profile = await getUserProfileSubset(authCtx.uid);
    if (!profile) {
      // First sync may not have run yet — create then read.
      await ensureProfileFor(authCtx);
      profile = await getUserProfileSubset(authCtx.uid);
    }
    return NextResponse.json({ success: true, profile }, { status: 200 });
  } catch (err) {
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
