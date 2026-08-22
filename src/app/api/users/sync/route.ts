import { NextRequest, NextResponse } from "next/server";
import { isAdminConfigured, verifyAuthToken } from "@/lib/firebase/admin";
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
      { success: false, error: "UNAUTHENTICATED", message: "Sign in to sync your profile." },
      { status: 401 }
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
