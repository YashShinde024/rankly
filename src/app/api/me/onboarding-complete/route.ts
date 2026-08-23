import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
  getAdminDb,
  isProductionDeployment,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import { FirestoreUnavailableError, markOnboardingComplete } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/me/onboarding-complete
 *
 * Marks onboarding as COMPLETE — called by the client ONLY after the audit
 * pipeline has fully succeeded (HTTP 200 + verified Firestore read-back).
 * Identity comes exclusively from the verified Firebase ID token.
 *
 * This guarantees onboardingCompleted=true can never precede a successful
 * analysis: a failed or interrupted audit leaves the profile resumable at
 * the Review step (onboardingStep=5, onboardingCompleted=false).
 *
 * INPUT CONTRACT (Phase 2 Step 5 §4): this endpoint deliberately accepts NO
 * body and reads NO client-controlled state. Completion is a server-side
 * decision gated on identity (verified Firebase token) alone. Any request
 * body is ignored.
 */
export async function POST(req: NextRequest) {
  let authCtx: AuthContext | null = null;
  try {
    authCtx = await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      console.error("[auth] Admin unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIREBASE_ADMIN_UNAVAILABLE",
          message: "Rankly's authentication service is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    throw err;
  }

  if (!authCtx) {
    return NextResponse.json(
      { success: false, error: "UNAUTHENTICATED", message: "Sign in to finish setting up." },
      { status: 401 }
    );
  }

  // Production: Firestore must be available — silently succeeding here would
  // strand the user in an unfinished workspace forever.
  if (isProductionDeployment() && !getAdminDb()) {
    console.error("[POST /api/me/onboarding-complete] Production deployment without Firestore configuration.");
    return NextResponse.json(
      {
        success: false,
        error: "FIRESTORE_NOT_CONFIGURED",
        message: "Rankly's storage isn't configured on this deployment. Please try again shortly.",
      },
      { status: 503 }
    );
  }

  try {
    // markOnboardingComplete performs its own read-back: success here means
    // onboardingCompleted=true is verifiably persisted.
    await markOnboardingComplete(authCtx.uid);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      console.error("[POST /api/me/onboarding-complete] Firestore unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIRESTORE_UNAVAILABLE",
          message: "Your workspace is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    console.error("[POST /api/me/onboarding-complete] Failed:", err);
    return NextResponse.json(
      { success: false, error: "ONBOARDING_COMPLETE_FAILED", message: "Couldn't finish updating your workspace." },
      { status: 500 }
    );
  }
}
