import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { validateAndNormalizeUrl } from "@/lib/security/ssrf";
import { antiAbuse } from "@/lib/security/rate-limiter";
import { fetchAuxiliaryFile, fetchWebsite, FetchError } from "@/lib/seo/fetcher";
import { parseHtml } from "@/lib/seo/parser";
import { analyzeSeo } from "@/lib/seo/analyzer";
import { calculateIntelligenceScores } from "@/lib/seo/scorer";
import { analyzeWithGemini, generateDeterministicAiFallback } from "@/lib/ai/gemini";
import { auditStore } from "@/lib/store/audit-store";
import {
  getAdminDb,
  verifyAuthToken,
  isProductionDeployment,
} from "@/lib/firebase/admin";
import { FirebaseAdminUnavailableError } from "@/lib/firebase/admin";
import {
  saveAuditToFirestore,
  getAuditFromFirestore,
  getDomainCooldown,
  DOMAIN_COOLDOWN_MS,
  tryClaimDomainCooldown,
  releaseDomainClaim,
  tryClaimGuestAudit,
  finalizeGuestAudit,
  releaseGuestClaim,
  consumeRateLimit,
  refundRateLimit,
  peekRateLimit,
  reserveRateLimits,
  rateLimitKey,
  getUserProfileSubset,
} from "@/lib/firebase/firestore-repo";
import { attachGuestCookie, readGuestId, createGuestId } from "@/lib/auth/guest";
import { enforceActiveStatus, enforceEmailVerified } from "@/lib/account/guard";
import { readJsonBody } from "@/lib/api/validate";
import { isCooldownBypassDomain } from "@/lib/security/cooldown-bypass";
import { enqueueCertificationReconciliationRetry, reconcileCertificationForAudit } from "@/lib/certification/records";
import type { AuthContext } from "@/lib/firebase/admin";
import type { AuditVisibility, RateLimitWindow } from "@/lib/firebase/firestore-repo";
import { detectPageType } from "@/lib/seo/page-classifier";
import { buildPageIntelligence } from "@/lib/seo/intelligence";
import { SeoAuditReport } from "@/types/audit";

/**
 * Collision-resistant audit ID: RKL- prefix + 24 hex chars (96 bits) from a
 * CSPRNG. Existing 12-hex IDs remain readable for backwards compatibility,
 * while new IDs make birthday collisions negligible at production volume.
 * Persistence still uses create-only writes as the final no-overwrite guard.
 */
function generateAuditRef(): string {
  return `RKL-${randomBytes(12).toString("hex").toUpperCase()}`;
}

export const maxDuration = 30; // 30s timeout for Vercel Serverless
export const dynamic = "force-dynamic";

// The platform permits 30 seconds, but this route deliberately stops work
// before that limit. The final reserve is for the atomic Firestore batch and
// response serialization; AI is always an optional enhancement.
const REQUEST_BUDGET_MS = 27_000;
const PERSISTENCE_RESERVE_MS = 4_500;
const MIN_AI_BUDGET_MS = 1_500;
const MAX_AI_BUDGET_MS = 6_500;

class AuditBudgetExceeded extends Error {
  constructor(readonly stage: string) {
    super("AUDIT_REQUEST_BUDGET_EXHAUSTED");
  }
}

/**
 * Server-side visibility decision shared by every consumer of an existing
 * report: private reports are visible ONLY to their verified owner.
 */
function isReportAccessible(
  record: { visibility: string; userId: string | null },
  viewerUid: string | null
): boolean {
  return record.visibility !== "private" || (!!viewerUid && record.userId === viewerUid);
}

/**
 * Client-safe message for a structured rate-limit rejection. The frontend has
 * its own copy of this mapping (src/lib/client/rate-limit-messages.ts); the
 * server message is the fallback for any consumer that reads `message` only.
 */
function rateLimitMessage(limitType: string | undefined): string {
  const base =
    limitType === "uid-hourly"
      ? "You've reached your hourly audit limit. Please try again later."
      : limitType === "ip-hourly"
      ? "Too many audit requests from this network. Please try again later."
      : limitType === "audit-pacing"
      ? "Please wait about 2 minutes before starting another audit."
      : limitType === "guest-daily"
      ? "You've used your free guest audits for today. Please try again later."
      : "You've reached the current audit limit. Please try again later.";
  return base;
}

export async function POST(req: NextRequest) {
  let currentStage = "VALIDATING";
  const auditStartedAtMs = Date.now();
  const stageMetrics: Record<string, number> = {};
  const deadlineMs = auditStartedAtMs + REQUEST_BUDGET_MS;
  const remainingMs = () => deadlineMs - Date.now();
  const requireBudget = (stage: string, reserveMs = 0) => {
    if (remainingMs() <= reserveMs) throw new AuditBudgetExceeded(stage);
  };

  // Entry diagnostics — safe booleans only, pinpoints production 503s fast.
  console.log(
    `[audit] start · firestore=${Boolean(getAdminDb())} · legacyBlob=${Boolean(process.env.BLOB_READ_WRITE_TOKEN)} · legacyKv=${Boolean(process.env.KV_REST_API_URL)} · gemini=${Boolean(process.env.GEMINI_API_KEY)}`
  );

  // NOTE: rate limits run AFTER the Firestore-first reuse decision below so a
  // successful same-domain reuse NEVER consumes any quota (guest slot, guest
  // IP daily allowance, or hourly windows). Reuse is a read, not an audit.

  // 1. Request body validation — STRICT SCHEMA (Phase 2 Step 5 §1/§2/§10).
  // application/json required, ≤8KB, plain object. Unknown extra fields are
  // ignored; the three accepted fields are strictly typed below.
  const bodyResult = await readJsonBody<{
    url?: unknown;
    websiteType?: unknown;
    goals?: unknown;
    visibility?: unknown;
  }>(req, { maxBytes: 8 * 1024 });
  if (!bodyResult.ok) {
    return NextResponse.json(
      { success: false, stage: "VALIDATING", error: bodyResult.error, message: bodyResult.message },
      { status: bodyResult.status }
    );
  }

  const { url, websiteType, goals, visibility: requestedVisibility } = bodyResult.data;

  // url: required, string, sane length (URLs beyond 2KB are rejected by the
  // normalizer anyway — this fails earlier and more clearly).
  if (typeof url !== "string" || url.trim().length === 0 || url.length > 2048) {
    return NextResponse.json(
      { success: false, stage: "VALIDATING", error: "MISSING_URL", message: "Enter a valid public website URL." },
      { status: 400 }
    );
  }

  // websiteType: optional; when present it must be a short lowercase token.
  if (
    websiteType !== undefined &&
    (typeof websiteType !== "string" || !/^[a-z0-9-]{2,32}$/.test(websiteType))
  ) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "INVALID_WEBSITE_TYPE",
        message: "Unsupported website type.",
      },
      { status: 400 }
    );
  }

  // goals: optional; when present it must be a known analysis focus.
  const VALID_GOALS = new Set(["all", "seo", "aeo", "geo"]);
  if (goals !== undefined && (typeof goals !== "string" || !VALID_GOALS.has(goals))) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "INVALID_GOALS",
        message: "Unsupported analysis focus.",
      },
      { status: 400 }
    );
  }

  // visibility: optional; when present it must be "public" or "private".
  if (
    requestedVisibility !== undefined &&
    requestedVisibility !== "public" &&
    requestedVisibility !== "private"
  ) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "INVALID_VISIBILITY",
        message: "Unsupported visibility setting.",
      },
      { status: 400 }
    );
  }

  // 3. Canonical URL Validation & SSRF Guard (Single source of truth)
  const validation = validateAndNormalizeUrl(url);
  if (!validation.isValid || !validation.normalizedUrl || !validation.domain) {
    return NextResponse.json(
      { success: false, stage: "VALIDATING", error: "INVALID_URL", message: validation.error || "That doesn't look like a valid website URL." },
      { status: 400 }
    );
  }

  const canonicalHostname = validation.domain;
  // `domain` is the www-stripped Firestore identity key. The bypass list is
  // exact-host only, so it deliberately uses the validated fetch hostname.
  const submittedHostname = new URL(validation.normalizedUrl).hostname;
  const cooldownBypassRequested = isCooldownBypassDomain(submittedHostname);
  const db = getAdminDb();

  // NOTE: the distributed identity-aware rate limit runs AFTER authentication
  // (section 4c below) so it can key on the verified UID for authenticated
  // users instead of only their IP.

  // Production deployments: Firestore is the ONLY persistence layer.
  // No silent legacy fallback — a missing configuration must fail loudly.
  if (isProductionDeployment() && !db) {
    console.error(
      "[audit] PRODUCTION deployment without Firestore configuration. " +
        "Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY in Vercel."
    );
    return NextResponse.json(
      {
        success: false,
        stage: "SAVING_REPORT",
        error: "FIRESTORE_NOT_CONFIGURED",
        message:
          "Rankly's report storage isn't configured on this deployment. This is a server configuration issue — please contact us if it persists.",
      },
      { status: 503 }
    );
  }

  // Storage availability gate — placed AFTER validation so malformed/invalid
  // requests still receive their specific 4xx. Local development only: with
  // neither Firestore nor a legacy durable store, fail fast.
  if (!db && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.KV_REST_API_URL) {
    console.error("[audit] No durable storage configured locally (no Firestore, Blob, or KV env vars).");
    return NextResponse.json(
      {
        success: false,
        stage: "SAVING_REPORT",
        error: "STORAGE_NOT_CONFIGURED",
        message:
          "Rankly can't save reports right now because persistent storage isn't configured on the server. This needs a deployment configuration fix — please try again later.",
      },
      { status: 503 }
    );
  }

  // 4. Authentication context (optional — guests are supported)
  // Admin infrastructure failure → 503, never a misleading 401.
  let authCtx: AuthContext | null = null;
  let persistenceState: "RESERVATION_PENDING" | "ANALYSIS_COMPLETE" | "PERSISTENCE_COMMITTED" | "VERIFIED" = "RESERVATION_PENDING";
  try {
    authCtx = await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      console.error("[auth] Admin unavailable during audit:", err.message);
      return NextResponse.json(
        {
          success: false,
          stage: "VALIDATING",
          error: "FIREBASE_ADMIN_UNAVAILABLE",
          message:
            "Rankly's authentication service is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    throw err;
  }

  // 4b. Resolve guest identity (signed httpOnly cookie) for unauthenticated users
  let guestId: string | null = null;
  if (!authCtx && db) {
    guestId = readGuestId(req) ?? createGuestId();
  }

  // ACCOUNT LIFECYCLE ENFORCEMENT: authenticated callers must hold an ACTIVE
  // account. Guests skip this check (no account exists). Deactivated /
  // deleting accounts are rejected BEFORE any reuse read or quota decision.
  if (authCtx) {
    const blocked = await enforceActiveStatus(authCtx.uid);
    if (blocked) return blocked;
    const emailBlocked = enforceEmailVerified(authCtx);
    if (emailBlocked) return emailBlocked;
  }

  const clientIp = antiAbuse.extractClientIp(req);

  // An allowlisted-domain bypass still requires Firestore: the domain state
  // and transactional claim remain authoritative. Never use the local-dev
  // in-memory cooldown as a bypass fallback.
  if (cooldownBypassRequested && !db) {
    console.error("[POST /api/audit] Allowlisted-domain cooldown check requires Firestore.");
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "FIRESTORE_ERROR",
        message: "Rankly couldn't verify this website's audit status. Please try again shortly.",
      },
      { status: 503 }
    );
  }

  /* ------------------------------------------------------------------ */
  /* 4d. FIRESTORE-FIRST REUSE DECISION (authoritative, side-effect-free) */
  /*                                                                     */
  /* Firestore alone decides whether a new analysis is needed. When the   */
  /* domain has a recent audit inside the 7-day cooldown AND that report  */
  /* is accessible to THIS requester, it is returned immediately: no      */
  /* website fetch, robots/sitemap probes, HTML parsing, deterministic    */
  /* scoring, Gemini call, new audit, or quota consumption of any kind.   */
  /* A failed read here is harmless: the atomic claim below re-validates  */
  /* reusability inside its own transaction (source of truth).           */
  /* ------------------------------------------------------------------ */
  if (db) {
    let reuseCandidateId: string | null = null;
    let reuseNextAllowedAtMs = 0;
    try {
      const fsCooldown = await getDomainCooldown(canonicalHostname);
      if (
        !cooldownBypassRequested &&
        fsCooldown?.latestAuditId &&
        fsCooldown.lastAuditAtMs > 0 &&
        Date.now() - fsCooldown.lastAuditAtMs < DOMAIN_COOLDOWN_MS
      ) {
        reuseCandidateId = fsCooldown.latestAuditId;
        reuseNextAllowedAtMs = fsCooldown.nextAllowedAtMs;
      }
    } catch (cooldownErr) {
      console.error("[POST /api/audit] Cooldown read failed:", cooldownErr);
      // Fall through — the claim transaction below enforces authoritatively.
    }

    if (cooldownBypassRequested) {
      console.info("[POST /api/audit] Cooldown bypass active for allowlisted domain");
    }

    if (reuseCandidateId) {
      const existing = await getAuditFromFirestore(reuseCandidateId).catch(() => null);
      if (existing && isReportAccessible(existing, authCtx?.uid ?? null)) {
        currentStage = "COMPLETE";
        console.info(`[audit] reused · id=${reuseCandidateId} · totalMs=${Date.now() - auditStartedAtMs}`);
        const res = NextResponse.json(
          {
            success: true,
            reused: true,
            auditId: reuseCandidateId,
            domain: canonicalHostname,
            report: existing.report,
            analyzedAt: existing.createdAtMs ? new Date(existing.createdAtMs).toISOString() : null,
            nextAllowedAt: reuseNextAllowedAtMs
              ? new Date(reuseNextAllowedAtMs).toISOString()
              : null,
            message: "This website was analyzed recently. Opening the existing report.",
          },
          { status: 200 }
        );
        if (guestId) attachGuestCookie(res, guestId);
        return res;
      }
      // Not accessible to THIS requester (another user's private report, an
      // expired guest report, or a dangling/corrupt reference) → there is NO
      // valid reusable report for this requester; proceed to a fresh audit.
    }
  }

  /* ------------------------------------------------------------------ */
  /* 4e. RATE LIMIT PREVIEW — NON-CONSUMING                              */
  /*                                                                     */
  /* QUOTA SAFETY INVARIANT: a request that does not START a new audit   */
  /* must never consume audit quota. Ordering below:                     */
  /*   1. validate → 2. auth → 3. reusable-report read (no side effects) */
  /*   4. NON-consuming previews (in-process + distributed)              */
  /*   5. atomic domain claim                                            */
  /*   6. atomic guest claim                                             */
  /*   7. ATOMIC multi-window reservation (rollback on partial failure)  */
  /*   8. start audit                                                    */
  /* Domain conflicts, guest conflicts, and limiter failures therefore   */
  /* never burn any window; and if one window rejects during final       */
  /* reservation, every earlier window is refunded automatically.        */
  /* ------------------------------------------------------------------ */
  const ipPeek = antiAbuse.peekIpLimit(clientIp);
  if (!ipPeek.allowed) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "RATE_LIMITED",
        limitType: "ip-hourly",
        message: rateLimitMessage("ip-hourly"),
        retryAfter: ipPeek.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": ipPeek.retryAfterSeconds.toString() },
      }
    );
  }

  const limitWindows: Array<{ key: string; max: number; windowMs: number; limitType: string }> = authCtx
    ? [
        { key: rateLimitKey("audit-uid", authCtx.uid), max: 5, windowMs: 60 * 60 * 1000, limitType: "uid-hourly" },
        { key: rateLimitKey("audit-ip", clientIp), max: 10, windowMs: 60 * 60 * 1000, limitType: "ip-hourly" },
        { key: rateLimitKey("audit-pacing-uid", authCtx.uid), max: 1, windowMs: 2 * 60 * 1000, limitType: "audit-pacing" },
      ]
    : [
        { key: rateLimitKey("audit-ip", clientIp), max: 2, windowMs: 60 * 60 * 1000, limitType: "ip-hourly" },
        { key: rateLimitKey("guest-audit-ip", clientIp), max: 2, windowMs: 24 * 60 * 60 * 1000, limitType: "guest-daily" },
        { key: rateLimitKey("audit-pacing-ip", clientIp), max: 1, windowMs: 2 * 60 * 1000, limitType: "audit-pacing" },
      ];

  // Read-only distributed previews (run in parallel to cut serial latency).
  // A definitive rejection answers 429 here; an infrastructure failure defers
  // to the fail-closed reservation below.
  let previewLimited:
    | { retryAfterSeconds: number; limitType?: string }
    | null = null;
  if (db) {
    const peeks = await Promise.all(
      limitWindows.map((w) => peekRateLimit(w.key, w.max, w.windowMs))
    );
    for (let i = 0; i < peeks.length; i++) {
      const peek = peeks[i];
      if (peek && !peek.allowed) {
        previewLimited = {
          retryAfterSeconds: peek.retryAfterSeconds,
          limitType: limitWindows[i].limitType,
        };
        break;
      }
    }
  }
  if (previewLimited) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "RATE_LIMITED",
        limitType: previewLimited.limitType,
        message: rateLimitMessage(previewLimited.limitType),
        retryAfter: previewLimited.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(previewLimited.retryAfterSeconds) } }
    );
  }

  // 5. Legacy LOCAL-DEV cooldown (no Firestore configured). Production reuse
  // is decided ABOVE by Firestore; the legacy in-process store is consulted
  // only in local development where Firebase is intentionally absent.
  if (!db) {
    const domainCheck = await antiAbuse.checkDomainCooldown(canonicalHostname);
    if (!domainCheck.allowed && domainCheck.existingAuditId) {
      const legacyReport = await auditStore.get(domainCheck.existingAuditId).catch(() => null);
      if (legacyReport) {
        const res = NextResponse.json(
          {
            success: true,
            reused: true,
            auditId: domainCheck.existingAuditId,
            domain: canonicalHostname,
            analyzedAt: null,
            nextAllowedAt: null,
            message: "This website was analyzed recently. Opening the existing report.",
          },
          { status: 200 }
        );
        if (guestId) attachGuestCookie(res, guestId);
        return res;
      }
      // Cooldown active but the referenced local-dev report is gone — fall
      // through so the claim below recovers the stale entry.
    }
  }

  // Server Concurrency Throttling
  if (!antiAbuse.acquireConcurrency()) {
    return NextResponse.json(
      {
        success: false,
        stage: "SERVER_CAPACITY",
        error: "SERVER_CAPACITY",
        message: "Rankly is processing several audits right now. Please try again shortly.",
      },
      { status: 503 }
    );
  }

  /** Release every claim/reservation taken so far (failure path helper). */
  let geminiConsumedWindows: string[] = [];
  const rollbackAll = async () => {
    if (reservedWindows.length > 0) {
      for (const w of reservedWindows) await refundRateLimit(w.key);
      reservedWindows = [];
    }
    if (guestClaimed) {
      await releaseGuestClaim(guestId!, operationClaimId);
      guestClaimed = false;
    }
    if (cooldownClaim?.claimed) {
      await releaseDomainClaim(canonicalHostname, cooldownClaim.previous, operationClaimId);
      cooldownClaim = null;
    }
  };

  // Server-generated operation identity is persisted with the domain claim.
  // It is never client-controlled and remains the audit ID for this operation.
  const operationAuditId = generateAuditRef();
  const operationClaimId = randomBytes(12).toString("hex");

  // Atomic 7-day cooldown claim (Firestore transaction).
  let cooldownClaim: Awaited<ReturnType<typeof tryClaimDomainCooldown>> | null = null;
  if (db) {
    try {
      cooldownClaim = await tryClaimDomainCooldown(canonicalHostname, {
        viewerUid: authCtx?.uid ?? null,
        bypassCooldown: cooldownBypassRequested,
        auditId: operationAuditId,
        claimId: operationClaimId,
      });
    } catch (claimErr) {
      console.error("[POST /api/audit] Cooldown claim failed:", claimErr);
      antiAbuse.releaseConcurrency();
      const failRes = NextResponse.json(
        {
          success: false,
          stage: "VALIDATING",
          error: "FIRESTORE_ERROR",
          message: "Rankly couldn't verify this website's audit status. Please try again shortly.",
        },
        { status: 503 }
      );
      if (guestId) attachGuestCookie(failRes, guestId);
      return failRes;
    }

    if (!cooldownClaim.claimed) {
      antiAbuse.releaseConcurrency();
      if (cooldownClaim.existingAuditId) {
        // Race fallback: a completed audit appeared between our fast-path read
        // and this claim. Serve it when accessible; otherwise a generic 409
        // without leaking any identifier.
        const fsReport = await getAuditFromFirestore(cooldownClaim.existingAuditId).catch(() => null);
        if (fsReport && isReportAccessible(fsReport, authCtx?.uid ?? null)) {
          currentStage = "COMPLETE";
          console.info(`[audit] reused-race · id=${cooldownClaim.existingAuditId} · totalMs=${Date.now() - auditStartedAtMs}`);
          const res = NextResponse.json(
            {
              success: true,
              reused: true,
              auditId: cooldownClaim.existingAuditId,
              domain: canonicalHostname,
              report: fsReport.report,
              analyzedAt: fsReport.createdAtMs ? new Date(fsReport.createdAtMs).toISOString() : null,
              nextAllowedAt: null,
              message: "This website was analyzed recently. Opening the existing report.",
            },
            { status: 200 }
          );
          if (guestId) attachGuestCookie(res, guestId);
          return res;
        }
        const res = NextResponse.json(
          {
            success: false,
            stage: "DOMAIN_COOLDOWN",
            error: "DOMAIN_COOLDOWN",
            message: `This website was recently analyzed. ${canonicalHostname} can be analyzed again in 7 days.`,
            domain: canonicalHostname,
          },
          { status: 409 }
        );
        if (guestId) attachGuestCookie(res, guestId);
        return res;
      }
      // Pending claim from a concurrent request — an actual in-progress
      // conflict; 409 is reserved for exactly this situation.
      const busyRes = NextResponse.json(
        {
          success: false,
          stage: "DOMAIN_COOLDOWN",
          error: "AUDIT_IN_PROGRESS",
          message: "This website is being analyzed right now. Please check back in a minute.",
        },
        { status: 409 }
      );
      if (guestId) attachGuestCookie(busyRes, guestId);
      return busyRes;
    }
  }

  // 6. Guest free-attempt claim — ATOMIC and taken BEFORE any quota is
  // consumed, so a blocked guest (already used / concurrent) never burns a
  // single rate-limit window.
  let guestClaimed = false;
  if (!authCtx && guestId && db) {
    try {
      const claim = await tryClaimGuestAudit(guestId, operationClaimId);
      if (!claim.claimed) {
        antiAbuse.releaseConcurrency();
        if (cooldownClaim?.claimed) {
          await releaseDomainClaim(canonicalHostname, cooldownClaim.previous, operationClaimId);
          cooldownClaim = null;
        }
        const res = NextResponse.json(
          {
            success: false,
            stage: claim.used ? "AUTH_REQUIRED" : "DOMAIN_COOLDOWN",
            error: claim.used ? "GUEST_LIMIT_REACHED" : "AUDIT_IN_PROGRESS",
            message: claim.used
              ? "You've used your free report. Create a free Rankly account to continue analyzing websites and keep your reports in one place."
              : "Your free report is being generated right now. Please check back in a minute.",
          },
          { status: claim.used ? 403 : 409 }
        );
        attachGuestCookie(res, guestId);
        return res;
      }
      guestClaimed = true;
    } catch (claimErr) {
      console.error("[POST /api/audit] Guest claim failed:", claimErr);
      antiAbuse.releaseConcurrency();
      if (cooldownClaim?.claimed) {
        await releaseDomainClaim(canonicalHostname, cooldownClaim.previous, operationClaimId);
        cooldownClaim = null;
      }
      const failRes = NextResponse.json(
        {
          success: false,
          stage: "VALIDATING",
          error: "FIRESTORE_ERROR",
          message: "Rankly couldn't verify your free-report status. Please try again shortly.",
        },
        { status: 503 }
      );
      attachGuestCookie(failRes, guestId);
      return failRes;
    }
  }

  // 7. FINAL ATOMIC RESERVATION of all distributed rate-limit windows.
  // Reached ONLY when the audit will actually start. Any rejection or
  // infrastructure failure here rolls back every previously reserved window,
  // releases the guest + domain claims, and consumes nothing.
  let reservedWindows: RateLimitWindow[] = [];
  if (db) {
    const reservation = await reserveRateLimits(limitWindows);
    if (!reservation.ok) {
      await rollbackAll();
      antiAbuse.releaseConcurrency();
      if (reservation.kind === "infra") {
        console.error("[POST /api/audit] Distributed limiter unavailable — failing closed.");
        const res = NextResponse.json(
          {
            success: false,
            stage: "VALIDATING",
            error: "RATE_LIMITER_UNAVAILABLE",
            message: "Rankly can't process new audits right now. Please try again shortly.",
          },
          { status: 503 }
        );
        if (guestId) attachGuestCookie(res, guestId);
        return res;
      }
      const res = NextResponse.json(
        {
          success: false,
          stage: "VALIDATING",
          error: "RATE_LIMITED",
          limitType: reservation.limitType,
          message: rateLimitMessage(reservation.limitType),
          retryAfter: reservation.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds) } }
      );
      if (guestId) attachGuestCookie(res, guestId);
      return res;
    }
    reservedWindows = reservation.reserved;

    // Local-dev in-process IP slot is consumed only now (after claims).
    const consumed = antiAbuse.consumeIpLimit(clientIp);
    if (!consumed.allowed) {
      await rollbackAll();
      antiAbuse.releaseConcurrency();
      const res = NextResponse.json(
        {
          success: false,
          stage: "VALIDATING",
          error: "RATE_LIMITED",
          limitType: "ip-hourly",
          message: rateLimitMessage("ip-hourly"),
          retryAfter: consumed.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(consumed.retryAfterSeconds) } }
      );
      if (guestId) attachGuestCookie(res, guestId);
      return res;
    }
  }

  try {
    // 6. Fetch Website HTML & Server Headers
    // The fetch URL preserves the user's submitted host (e.g. www.example.com);
    // canonicalHostname remains the cooldown/identity key.
    currentStage = "FETCHING_WEBSITE";
    const targetUrl = validation.fetchUrl ?? validation.normalizedUrl;
    requireBudget("FETCHING_WEBSITE", PERSISTENCE_RESERVE_MS);
    const tFetch = Date.now();
    const fetchResult = await fetchWebsite(targetUrl, { deadlineMs });
    requireBudget("FETCHING_WEBSITE", PERSISTENCE_RESERVE_MS);

    // 7. Parallel Probes for robots.txt & sitemap.xml
    const baseUrl = new URL(fetchResult.finalUrl).origin;
    const [robotsTxt, sitemapXml] = await Promise.all([
      fetchAuxiliaryFile(baseUrl, "/robots.txt", { deadlineMs }),
      fetchAuxiliaryFile(baseUrl, "/sitemap.xml", { deadlineMs }),
    ]);
    stageMetrics.fetchMs = Date.now() - tFetch;

    // 8. Cheerio DOM & Signal Parser
    const tParse = Date.now();
    const parsedDoc = parseHtml(fetchResult.html, fetchResult.finalUrl);
    stageMetrics.parseMs = Date.now() - tParse;

    // 9. Page-Type Detection (Deterministic classification)
    const pageType = detectPageType(parsedDoc, fetchResult.finalUrl);

    // 10. SEO, AEO, and GEO Deterministic Analyzers (Page-Type Aware)
    currentStage = "ANALYZING_SIGNALS";
    const tAnalyze = Date.now();
    const checks = analyzeSeo(fetchResult, parsedDoc, robotsTxt, sitemapXml, pageType);

    // 10b. Deterministic page intelligence (measurable facts only — never
    // touches scores; the AI layer cannot see or mutate this block).
    const pageIntelligence = buildPageIntelligence(parsedDoc, fetchResult);
    stageMetrics.analyzeMs = Date.now() - tAnalyze;

    // 11. Multi-Pillar Strict Scoring Engine — deductions, ceilings,
    // breakdown, confidence, priorities, signal matrix.
    const tScore = Date.now();
    const {
      overallScore,
      scoreInterpretation,
      scoreDeductions,
      scoreAccounting,
      executiveSummary,
      pillars,
      categories,
      aeoSignals,
      geoSignals,
      visibilityRadar,
      summary,
      nextSteps,
      rawPillarScores,
      scoreCeilings,
      pillarBreakdown,
      auditConfidence,
      whyNotHigher,
      signalMatrix,
      couldntVerify,
      quickWins,
      deepFixes,
      scoreVersion,
      milestones,
    } = calculateIntelligenceScores(
      checks,
      parsedDoc,
      pageType,
      {
        htmlFetched: true, // a FetchError would have thrown before scoring
        robotsVerified: robotsTxt.exists || robotsTxt.status >= 400,
        sitemapVerified: sitemapXml.exists || sitemapXml.status >= 400,
      }
    );
    stageMetrics.scoreMs = Date.now() - tScore;

    // 12. AI Layer (Gemini is optional and shares the request deadline).
    // The AI call can never consume the whole Vercel runtime: a bounded
    // timeout falls back to deterministic output instead of failing.
    currentStage = "GENERATING_AI_INSIGHTS";
    const tAi = Date.now();
    let aiInsightResult: { aiInsight: SeoAuditReport["aiInsight"]; recommendations: SeoAuditReport["recommendations"] };

    const aiBudgetMs = Math.min(MAX_AI_BUDGET_MS, remainingMs() - PERSISTENCE_RESERVE_MS);
    const geminiConfigured = Boolean(
      db && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here"
    );
    // Do not consume a safety-quota slot for a call that cannot fit before
    // the persistence reserve, or when Gemini is not configured.
    let geminiSafetyAllowed = geminiConfigured && aiBudgetMs >= MIN_AI_BUDGET_MS;
    if (geminiSafetyAllowed) {
      const geminiHourKey = rateLimitKey("gemini-app-hour", "global");
      const geminiDayKey = rateLimitKey("gemini-app-day", "global");
      const hourRes = await consumeRateLimit(geminiHourKey, 5, 60 * 60 * 1000);
      if (hourRes && !hourRes.allowed) {
        console.warn("[POST /api/audit] Gemini hourly safety cap reached (5/hr) — falling back to deterministic synthesis");
        geminiSafetyAllowed = false;
      } else if (hourRes?.allowed) {
        geminiConsumedWindows.push(geminiHourKey);
        const dayRes = await consumeRateLimit(geminiDayKey, 50, 24 * 60 * 60 * 1000);
        if (dayRes && !dayRes.allowed) {
          console.warn("[POST /api/audit] Gemini daily safety cap reached (50/day) — falling back to deterministic synthesis");
          geminiSafetyAllowed = false;
          await refundRateLimit(geminiHourKey);
          geminiConsumedWindows = [];
        } else if (dayRes?.allowed) {
          geminiConsumedWindows.push(geminiDayKey);
        }
      }
    }

    if (!geminiSafetyAllowed || aiBudgetMs < MIN_AI_BUDGET_MS) {
      aiInsightResult = generateDeterministicAiFallback(canonicalHostname, overallScore, categories, checks);
    } else {
      try {
        const aiController = new AbortController();
        const aiTimer = setTimeout(() => aiController.abort(), aiBudgetMs);
        try {
          aiInsightResult = await analyzeWithGemini(canonicalHostname, overallScore, categories, checks, {
            signal: aiController.signal,
          });
        } finally {
          clearTimeout(aiTimer);
        }
      } catch (aiErr) {
        console.warn(
          "[POST /api/audit] Gemini AI error or timeout (falling back to deterministic):",
          aiErr instanceof Error ? aiErr.message : aiErr
        );
        aiInsightResult = generateDeterministicAiFallback(canonicalHostname, overallScore, categories, checks);
      }
    }

    const { aiInsight, recommendations } = aiInsightResult;
    stageMetrics.aiMs = Date.now() - tAi;

    // 13. Build Final Structured Report with Verified Canonical Identity
    const totalImgs = parsedDoc.images.length;
    const missingAltCount = parsedDoc.images.filter((img) => !img.hasAlt).length;
    const now = new Date();
    const formattedDate =
      now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
      " · " +
      now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }) +
      " IST";

    const auditId = operationAuditId;

    const report: SeoAuditReport = {
      id: auditId,
      url: fetchResult.finalUrl,
      domain: canonicalHostname,
      title: parsedDoc.title || `${canonicalHostname} — Search & AI Visibility Intelligence`,
      pageType,
      timestamp: now.toISOString(), // legacy field; Firestore createdAt stays authoritative
      formattedDate,
      overallScore,
      scoreInterpretation,
      scoreVersion,
      scoreDeductions,
      scoreAccounting,
      executiveSummary,
      pillars,
      categories,
      summary,
      snapshot: {
        domain: canonicalHostname,
        title: parsedDoc.title || "Not detected",
        titleLength: parsedDoc.title?.length || 0,
        metaDescriptionPresent: Boolean(parsedDoc.metaDescription),
        metaDescriptionLength: parsedDoc.metaDescription?.length || 0,
        h1Count: parsedDoc.h1s.length,
        h1Text: parsedDoc.h1s[0] || undefined,
        totalImages: totalImgs,
        imagesMissingAlt: missingAltCount,
        internalLinksCount: parsedDoc.internalLinks.length,
        externalLinksCount: parsedDoc.externalLinks.length,
        hasSchemaJsonLd: parsedDoc.jsonLdBlocks.length > 0,
        schemaTypesCount: parsedDoc.schemaTypes.length,
        schemaTypes: parsedDoc.schemaTypes,
        hasOpenGraph: Boolean(parsedDoc.ogTitle || parsedDoc.ogImage),
        hasTwitterCard: Boolean(parsedDoc.twitterCard),
        wordCount: parsedDoc.wordCount,
        isHttps: fetchResult.isHttps,
        httpStatus: fetchResult.status,
        responseTimeMs: fetchResult.responseTimeMs,
        contentType: fetchResult.contentType,
        headingCounts: {
          h1: parsedDoc.h1s.length,
          h2: parsedDoc.h2s.length,
          h3: parsedDoc.h3s.length,
          h4: parsedDoc.h4s.length,
        },
      },
      headingTree: parsedDoc.headingTree,
      aeoSignals,
      geoSignals,
      visibilityRadar,
      checks,
      aiInsight,
      recommendations,
      nextSteps,
      technicalDetails: {
        protocol: fetchResult.isHttps ? "HTTPS" : "HTTP",
        httpStatus: fetchResult.status,
        responseTimeMs: fetchResult.responseTimeMs,
        contentType: fetchResult.contentType,
        contentLengthBytes: fetchResult.contentLength,
        redirectCount: fetchResult.redirectCount,
        canonicalUrl: parsedDoc.canonicalUrl,
        robotsTxtStatus: robotsTxt.exists ? `Found (${robotsTxt.status} OK)` : "Not found",
        sitemapStatus: sitemapXml.exists ? `Found (${sitemapXml.status} OK)` : "Not found",
        viewport: parsedDoc.viewport,
        robotsMeta: parsedDoc.robotsMeta || "index, follow",
      },
      /* v3 report intelligence */
      rawPillarScores,
      scoreCeilings,
      pillarBreakdown,
      auditConfidence,
      whyNotHigher,
      signalMatrix,
      couldntVerify,
      quickWins,
      deepFixes,
      pageIntelligence,
      milestones,
    };

    // 14. Persist to durable storage & record 7-day cooldown.
    // Persistence failure must fail the request — never return a success + dead link.
    // Firestore is the authoritative store; the legacy engine is a fallback when
    // Firebase is not configured. The guest audit is consumed ONLY after a
    // successful, verified save.
    currentStage = "SAVING_REPORT";
    const tSave = Date.now();
    persistenceState = "ANALYSIS_COMPLETE";
    requireBudget("SAVING_REPORT", PERSISTENCE_RESERVE_MS);

    // VISIBILITY POLICY:
    //   Authenticated user reports → defaults to "private" (owner-only access),
    //   or "public" if explicitly requested. Guest reports → public but temporary
    //   (7-day expiry, enforced at read time).
    const visibility: AuditVisibility = authCtx
      ? (requestedVisibility === "public" ? "public" : "private")
      : "public";

    // Audit settings: use what the client sent, but for authenticated users
    // fall back to the PERSISTED onboarding values — never silently revert to
    // saas/all when the user selected something else in their workspace setup.
    let effectiveWebsiteType =
      typeof websiteType === "string" && websiteType.trim() ? websiteType : null;
    let effectiveGoals = typeof goals === "string" && goals.trim() ? goals : null;
    if (authCtx && (!effectiveWebsiteType || !effectiveGoals)) {
      const profile = await getUserProfileSubset(authCtx.uid).catch(() => null);
      effectiveWebsiteType = effectiveWebsiteType ?? profile?.onboarding.websiteType ?? "saas";
      effectiveGoals = effectiveGoals ?? profile?.onboarding.goals ?? "all";
    }
    requireBudget("SAVING_REPORT", PERSISTENCE_RESERVE_MS);

    try {
      if (db) {
        await saveAuditToFirestore(report, {
          userId: authCtx?.uid ?? null,
          guestId: authCtx ? null : guestId,
          visibility,
          websiteType: effectiveWebsiteType ?? "saas",
          analysisType: effectiveGoals ?? "all",
          domainAudit: { hostname: canonicalHostname, when: now, claimId: operationClaimId },
        });
        persistenceState = "PERSISTENCE_COMMITTED";
      } else {
        await auditStore.set(report);
        await antiAbuse.recordDomainAudit(canonicalHostname, auditId);
      }
    } catch (persistErr) {
      console.error(`[POST /api/audit] Durable persistence failed for ${auditId}:`, persistErr);
      // Release EVERY claim and refund EVERY reserved window — a persistence
      // failure must not burn the domain slot, guest attempt, or any
      // rate-limit window.
      let definitelyNotCommitted = false;
      try {
        definitelyNotCommitted = !(await getAuditFromFirestore(auditId));
      } catch {}
      if (definitelyNotCommitted) await rollbackAll();
      const failRes = NextResponse.json(
        {
          success: false,
          stage: "SAVING_REPORT",
          error: definitelyNotCommitted ? "PERSISTENCE_FAILED" : "PERSISTENCE_VERIFY_FAILED",
          ...(definitelyNotCommitted ? {} : { reportPersisted: true, auditId }),
          message:
            "Your website was analyzed successfully, but Rankly couldn't save the report right now. This is temporary — please try again in a moment.",
        },
        { status: 503 }
      );
      if (guestId) attachGuestCookie(failRes, guestId);
      return failRes;
    }

    // 15. Read the exact report back from durable storage before responding.
    let saved: SeoAuditReport | null = null;
    if (db) {
      const fsSaved = await getAuditFromFirestore(auditId).catch(() => null);
      saved = fsSaved?.report ?? null;
    } else {
      saved = await auditStore.get(auditId);
    }
    if (!saved || saved.overallScore !== report.overallScore) {
      console.error(`[POST /api/audit] Persistence verification failed for ${auditId}`);
      const verifyRes = NextResponse.json(
        {
          success: false,
          stage: "SAVING_REPORT",
          error: "PERSISTENCE_VERIFY_FAILED",
          reportPersisted: true,
          auditId,
          message:
            "The report was generated but couldn't be verified in storage. Please try again in a moment.",
        },
        { status: 503 }
      );
      if (guestId) attachGuestCookie(verifyRes, guestId);
      return verifyRes;
    }
    persistenceState = "VERIFIED";

    // 16. Success — only NOW convert the pending guest claim into real usage,
    // VERIFIED by read-back. A failed finalization must never be reported as a
    // silent success (authoritative consumption state would be uncertain) and
    // must never release the claim or refund quota (that mints a free-audit
    // bypass). The persisted report is NOT deleted: it stays reachable, and
    // same-domain reuse serves it while guest state converges. The response is
    // a recoverable failure that carries the auditId.
    if (guestClaimed && guestId && db) {
      const finalized = await finalizeGuestAudit(guestId, auditId, operationClaimId);
      if (!finalized) {
        console.error(
          `[POST /api/audit] Guest finalization could not be verified for guests/${guestId} · audit ${auditId} (report persisted)`
        );
        const finRes = NextResponse.json(
          {
            success: false,
            stage: "SAVING_REPORT",
            error: "GUEST_FINALIZATION_FAILED",
            reportPersisted: true,
            auditId,
            message:
              "Your report was saved, but Rankly couldn't confirm your free-report status. You can open your report directly — no need to analyze again.",
          },
          { status: 503 }
        );
        attachGuestCookie(finRes, guestId);
        return finRes;
      }
    }

    currentStage = "COMPLETE";
    stageMetrics.saveMs = Date.now() - tSave;
    stageMetrics.totalMs = Date.now() - auditStartedAtMs;
    console.info(
      `[audit] complete · id=${auditId} · ai=${aiInsight.isAvailable ? "gemini" : "fallback"} · fetchMs=${stageMetrics.fetchMs ?? 0} parseMs=${stageMetrics.parseMs ?? 0} analyzeMs=${stageMetrics.analyzeMs ?? 0} scoreMs=${stageMetrics.scoreMs ?? 0} aiMs=${stageMetrics.aiMs ?? 0} saveMs=${stageMetrics.saveMs ?? 0} totalMs=${stageMetrics.totalMs}`
    );

    // Certification reconciliation — fail-open by design. It reads the
    // authoritative stored audit and computes eligibility server-side, so a
    // failure here must never break, delay, or reshape a completed audit.
    if (db) {
      try {
        await reconcileCertificationForAudit(auditId);
      } catch (certErr) {
        console.error(`[POST /api/audit] Certification reconciliation failed for ${auditId}:`, certErr);
        // Tests and older deploys may carry a narrow reconciler adapter;
        // preserve the audit's fail-open contract even if queue persistence is
        // itself unavailable.
        if (typeof enqueueCertificationReconciliationRetry === "function") {
          await enqueueCertificationReconciliationRetry(auditId).catch(() => {});
        }
      }
    }

    const successRes = NextResponse.json(
      {
        success: true,
        stage: "COMPLETE",
        auditId: report.id,
        report,
      },
      { status: 200 }
    );
    if (guestId) attachGuestCookie(successRes, guestId);
    return successRes;
  } catch (err: unknown) {
    console.error(`[POST /api/audit] Failure at stage ${currentStage}:`, err);
    // Release ALL claims and refund ALL reserved windows — failed audits must
    // not permanently burn the domain's cooldown slot, the guest's free
    // attempt, or any rate-limit window.
    if (persistenceState !== "PERSISTENCE_COMMITTED" && persistenceState !== "VERIFIED") {
      await rollbackAll();
    }

    if (err instanceof AuditBudgetExceeded) {
      return NextResponse.json(
        {
          success: false,
          stage: err.stage,
          error: "TIMEOUT",
          message: "The website took too long to respond. Please try again shortly.",
        },
        { status: 408 }
      );
    }

    if (err instanceof FetchError) {
      // internalCode gives production logs a stable, searchable category
      // (DNS_FAILURE / TLS_FAILURE / TIMEOUT / …) without exposing internals.
      console.error(
        `[POST /api/audit] Fetch failure · stage=${currentStage} · code=${err.internalCode} · http=${err.statusCode}`
      );
      return NextResponse.json(
        {
          success: false,
          stage: currentStage,
          error: err.internalCode,
          message: err.userMessage,
        },
        { status: err.statusCode }
      );
    }

    // NEVER echo raw error text to clients — it can leak stack details,
    // Firestore internals, or infrastructure specifics. Full diagnostics go
    // to server logs only; clients get a stable code + generic message.
    return NextResponse.json(
      {
        success: false,
        stage: currentStage,
        error: "INTERNAL_ERROR",
        message: "An unexpected error occurred while analyzing the website. Please try again.",
      },
      { status: 500 }
    );
  } finally {
    antiAbuse.releaseConcurrency();
  }
}

/**
 * READ-ONLY reuse check (`GET /api/audit?url=…`).
 *
 * Lets the onboarding UI truthfully say "Already analyzed" BEFORE any
 * analysis is implied, instead of discovering reuse only after the user
 * presses Analyze. Mirrors POST section 4d exactly:
 *  - same canonicalization/SSRF validation;
 *  - same 7-day cooldown window;
 *  - same visibility rule (another user's private report is NEVER revealed);
 *  - zero side effects: no quota consumption, no claims, no writes.
 * A failed check returns success:false and the client falls back to the
 * normal flow — the check is a UX hint, never authoritative.
 */
export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url") ?? "";
  const validation = validateAndNormalizeUrl(rawUrl);
  if (!validation.isValid || !validation.normalizedUrl || !validation.domain) {
    return NextResponse.json({ success: false, error: "INVALID_URL" }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: true, reused: false });

  // Optional auth — guests may check their own (public/guest) reports too.
  let authCtx: AuthContext | null = null;
  try {
    authCtx = await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      return NextResponse.json({ success: false, error: "FIREBASE_ADMIN_UNAVAILABLE" }, { status: 503 });
    }
    throw err;
  }

  // Deactivated/deleting accounts cannot probe reuse either.
  if (authCtx) {
    const blocked = await enforceActiveStatus(authCtx.uid);
    if (blocked) return blocked;
  }

  try {
    const cooldown = await getDomainCooldown(validation.domain);
    if (
      !isCooldownBypassDomain(new URL(validation.normalizedUrl).hostname) &&
      cooldown?.latestAuditId &&
      cooldown.lastAuditAtMs > 0 &&
      Date.now() - cooldown.lastAuditAtMs < DOMAIN_COOLDOWN_MS
    ) {
      const existing = await getAuditFromFirestore(cooldown.latestAuditId).catch(() => null);
      if (existing && isReportAccessible(existing, authCtx?.uid ?? null)) {
        return NextResponse.json({
          success: true,
          reused: true,
          auditId: cooldown.latestAuditId,
          domain: validation.domain,
          analyzedAt: existing.createdAtMs ? new Date(existing.createdAtMs).toISOString() : null,
          nextAllowedAt: cooldown.nextAllowedAtMs
            ? new Date(cooldown.nextAllowedAtMs).toISOString()
            : null,
        });
      }
    }
    // Not reusable for THIS requester — deliberately indistinguishable from
    // "no report exists" so private-report existence is never leaked.
    return NextResponse.json({ success: true, reused: false });
  } catch (err) {
    console.error("[GET /api/audit] Reuse check failed:", err);
    return NextResponse.json({ success: false, error: "CHECK_FAILED" }, { status: 503 });
  }
}
