import { NextRequest, NextResponse } from "next/server";
import {
  getAdminDb,
  isProductionDeployment,
} from "@/lib/firebase/admin";
import { ensureUserProfile, FirestoreUnavailableError, verifyUserProfileWrite } from "@/lib/firebase/firestore-repo";
import { reconcileUserAudits } from "@/lib/certification/records";
import { requireActiveUser } from "@/lib/account/guard";
import { cleanStringField, readJsonBody, sanitizeProfileLinks } from "@/lib/api/validate";

export const dynamic = "force-dynamic";

const VALID_GOALS = new Set(["all", "seo", "aeo", "geo"]);
const VALID_TYPE_RE = /^[a-z]{2,16}$/;
const BIO_MAX = 240;

/**
 * ONE canonical onboarding step model, shared by UI, sync, and completion:
 *   1 Identity · 2 Website type · 3 Website · 4 Focus · 5 Personalize ·
 *   6 Review. Completion writes onboardingCompleted=true + step=6.
 */
export const ONBOARDING_TOTAL_STEPS = 6;

interface SyncBody {
  nickname?: unknown;
  bio?: unknown;
  links?: unknown;
  onboarding?: unknown;
  onboardingStep?: unknown;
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
  // Lifecycle guard: deactivated/deleting accounts can never sync profile
  // writes. allowMissing lets FIRST sync create the profile document.
  const auth = await requireActiveUser(req, { allowMissing: true });
  if ("res" in auth) return auth.res;
  const authCtx = auth.ctx;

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

  // Body: STRICT SCHEMA (Phase 2 Step 5 §2/§3 + Phase 3 Step 2 §9).
  // application/json, ≤8KB, plain object. Accepted client profile data:
  // nickname, bio, links, onboarding drafts, onboardingStep. uid, email,
  // provider, plan, timestamps and onboardingCompleted are ALWAYS derived
  // from the verified token / server state — never the body. photoURL is
  // managed exclusively by /api/me/photo (upload validates bytes and pins
  // ownership server-side).
  const bodyResult = await readJsonBody<SyncBody>(req, { maxBytes: 8 * 1024 });
  if (!bodyResult.ok) {
    return NextResponse.json(
      { success: false, error: bodyResult.error, message: bodyResult.message },
      { status: bodyResult.status }
    );
  }
  const body: SyncBody = bodyResult.data;

  const nickname =
    typeof body.nickname === "string" && body.nickname.trim().length > 0 && body.nickname.trim().length <= 60
      ? body.nickname.trim()
      : undefined;

  // Optional bio: control chars stripped, whitespace normalized, ≤240 chars.
  // An explicitly provided empty string clears it; absence leaves it alone.
  let bio: string | undefined;
  if (typeof body.bio === "string") {
    const cleaned = cleanStringField(body.bio, { max: BIO_MAX });
    if (cleaned === null && body.bio.trim() !== "") {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_BIO",
          message: `Bio must be plain text up to ${BIO_MAX} characters.`,
        },
        { status: 400 }
      );
    }
    bio = cleaned ?? "";
  }

  // Optional links: https-only, platform host allowlists enforced server-side.
  const sanitizedLinks = sanitizeProfileLinks(body.links);
  if (body.links !== undefined && body.links !== null && sanitizedLinks === null) {
    return NextResponse.json(
      { success: false, error: "INVALID_LINKS", message: "Links must be a valid object of HTTPS URLs." },
      { status: 400 }
    );
  }
  const invalidLinkCount =
    typeof body.links === "object" && body.links !== null && !Array.isArray(body.links)
      ? Object.entries(body.links as Record<string, unknown>).filter(
          ([k, v]) =>
            typeof v === "string" &&
            v.trim() !== "" &&
            !(sanitizedLinks && k in sanitizedLinks)
        ).length
      : 0;
  if (invalidLinkCount > 0) {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_LINK",
        message: "One or more links were rejected. Use full https:// URLs (correct platform for named fields).",
      },
      { status: 400 }
    );
  }

  let onboarding: { websiteType?: string; goals?: string; website?: string } | undefined;
  if (body.onboarding && typeof body.onboarding === "object" && !Array.isArray(body.onboarding)) {
    const ob = body.onboarding as Record<string, unknown>;
    onboarding = {};
    if (typeof ob.websiteType === "string" && VALID_TYPE_RE.test(ob.websiteType)) {
      onboarding.websiteType = ob.websiteType;
    }
    if (typeof ob.goals === "string" && VALID_GOALS.has(ob.goals)) {
      onboarding.goals = ob.goals;
    }
    if (typeof ob.website === "string" && ob.website.trim().length > 0 && ob.website.trim().length <= 500) {
      onboarding.website = ob.website.trim();
    }
    if (Object.keys(onboarding).length === 0) onboarding = undefined;
  }

  const onboardingStep =
    typeof body.onboardingStep === "number" && Number.isFinite(body.onboardingStep)
      ? Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, Math.round(body.onboardingStep)))
      : undefined;

  const hasProfileChanges =
    nickname !== undefined ||
    bio !== undefined ||
    sanitizedLinks !== null ||
    onboarding !== undefined ||
    onboardingStep !== undefined;

  try {
    const created = await ensureUserProfile(
      {
        uid: authCtx.uid,
        displayName: authCtx.name,
        email: authCtx.email,
        photoURL: authCtx.picture,
        provider: authCtx.provider,
      },
      // onboardingCompleted is deliberately NOT forwarded — server-controlled.
      {
        nickname,
        ...(bio !== undefined ? { bio } : {}),
        ...(sanitizedLinks !== null ? { links: sanitizedLinks } : {}),
        onboarding,
        onboardingStep,
      }
    );
    // Read-back: 200 is returned ONLY once users/{uid} verifiably exists in
    // Firestore — never on the strength of a write that "didn't throw".
    if (created || hasProfileChanges) await verifyUserProfileWrite(authCtx.uid);

    // If the authenticated user has verified their email, reconcile any qualifying
    // public audits they own (e.g. previously linked guest audits). Fail-safe and asynchronous.
    if (authCtx.emailVerified) {
      reconcileUserAudits(authCtx.uid, 25).catch((err) =>
        console.error("[POST /api/users/sync] Background reconcileUserAudits error:", err instanceof Error ? err.message : err)
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      console.error("[POST /api/users/sync] Firestore unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIRESTORE_UNAVAILABLE",
          message: "Rankly's profile storage isn't available right now. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    console.error("[POST /api/users/sync] Failed:", err);
    return NextResponse.json(
      { success: false, error: "SYNC_FAILED", message: "Couldn't sync your profile right now." },
      { status: 500 }
    );
  }
}
