import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
  getAdminDb,
  isProductionDeployment,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import { ensureUserProfile } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

const VALID_GOALS = new Set(["all", "seo", "aeo", "geo"]);
const VALID_TYPE_RE = /^[a-z]{2,16}$/;

interface SyncBody {
  nickname?: unknown;
  onboarding?: unknown;
  onboardingStep?: unknown;
  onboardingCompleted?: unknown;
}

/**
 * POST /api/users/sync
 * Creates/updates the caller's Firestore profile after sign-in, and persists
 * onboarding drafts (nickname, website type, goals, current step) so a user
 * who leaves midway can resume.
 *
 * Identity comes exclusively from the verified ID token — never the body.
 */
export async function POST(req: NextRequest) {
  let authCtx: AuthContext | null = null;
  try {
    authCtx = await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      // Server-side Firebase infrastructure failure — never mask as 401.
      console.error("[auth] Admin unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIREBASE_ADMIN_UNAVAILABLE",
          message:
            "Rankly's authentication service is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    throw err;
  }

  if (!authCtx) {
    return NextResponse.json(
      { success: false, error: "UNAUTHENTICATED", message: "Sign in to sync your profile." },
      { status: 401 }
    );
  }

  // Production: Firestore is the ONLY profile store. A missing configuration
  // must surface as 503 — never as 200 with nothing persisted.
  if (isProductionDeployment() && !getAdminDb()) {
    console.error("[POST /api/users/sync] Production deployment without Firestore configuration.");
    return NextResponse.json(
      {
        success: false,
        error: "FIRESTORE_NOT_CONFIGURED",
        message: "Rankly's profile storage isn't configured on this deployment. Please try again shortly.",
      },
      { status: 503 }
    );
  }

  let body: SyncBody = {};
  try {
    body = (await req.json()) as SyncBody;
  } catch {
    // empty body is fine
  }

  const nickname =
    typeof body.nickname === "string" && body.nickname.trim().length > 0 && body.nickname.trim().length <= 60
      ? body.nickname.trim()
      : undefined;

  let onboarding: { websiteType?: string; goals?: string } | undefined;
  if (body.onboarding && typeof body.onboarding === "object") {
    const ob = body.onboarding as Record<string, unknown>;
    onboarding = {};
    if (typeof ob.websiteType === "string" && VALID_TYPE_RE.test(ob.websiteType)) {
      onboarding.websiteType = ob.websiteType;
    }
    if (typeof ob.goals === "string" && VALID_GOALS.has(ob.goals)) {
      onboarding.goals = ob.goals;
    }
    if (Object.keys(onboarding).length === 0) onboarding = undefined;
  }

  const onboardingStep =
    typeof body.onboardingStep === "number" && Number.isFinite(body.onboardingStep)
      ? Math.max(1, Math.min(5, Math.round(body.onboardingStep)))
      : undefined;

  const onboardingCompleted =
    typeof body.onboardingCompleted === "boolean" ? body.onboardingCompleted : undefined;

  try {
    await ensureUserProfile(
      {
        uid: authCtx.uid,
        displayName: authCtx.name,
        email: authCtx.email,
        photoURL: authCtx.picture,
        provider: authCtx.provider,
      },
      { nickname, markLogin: true, onboarding, onboardingStep, onboardingCompleted }
    );
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    console.error("[POST /api/users/sync] Failed:", err);
    return NextResponse.json(
      { success: false, error: "SYNC_FAILED", message: "Couldn't sync your profile right now." },
      { status: 500 }
    );
  }
}
