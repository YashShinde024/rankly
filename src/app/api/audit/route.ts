import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { validateAndNormalizeUrl } from "@/lib/security/ssrf";
import { antiAbuse } from "@/lib/security/rate-limiter";
import { fetchAuxiliaryFile, fetchWebsite, FetchError } from "@/lib/seo/fetcher";
import { parseHtml } from "@/lib/seo/parser";
import { analyzeSeo } from "@/lib/seo/analyzer";
import { calculateIntelligenceScores } from "@/lib/seo/scorer";
import { analyzeWithGemini } from "@/lib/ai/gemini";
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
  recordDomainAuditInFirestore,
  getDomainCooldown,
  DOMAIN_COOLDOWN_MS,
  tryClaimDomainCooldown,
  releaseDomainClaim,
  tryClaimGuestAudit,
  finalizeGuestAudit,
  releaseGuestClaim,
  refundRateLimit,
  consumeRateLimit,
  rateLimitKey,
  getUserProfileSubset,
} from "@/lib/firebase/firestore-repo";
import { attachGuestCookie, readGuestId, createGuestId } from "@/lib/auth/guest";
import { readJsonBody } from "@/lib/api/validate";
import type { AuthContext } from "@/lib/firebase/admin";
import type { AuditVisibility } from "@/lib/firebase/firestore-repo";
import { detectPageType } from "@/lib/seo/page-classifier";
import { SeoAuditReport } from "@/types/audit";

/**
 * Collision-resistant audit ID: RKL- prefix + 12 hex chars (48 bits) from a
 * CSPRNG. Combined with the Firestore document write (which fails loudly on
 * an unexpected overwrite in dev rules), collision probability per pair is
 * ~2^-96 — negligible at production volumes.
 */
function generateAuditRef(): string {
  return `RKL-${randomBytes(6).toString("hex").toUpperCase()}`;
}

export const maxDuration = 30; // 30s timeout for Vercel Serverless
export const dynamic = "force-dynamic";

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

export async function POST(req: NextRequest) {
  let currentStage = "VALIDATING";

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
  const bodyResult = await readJsonBody<{ url?: unknown; websiteType?: unknown; goals?: unknown }>(
    req,
    { maxBytes: 8 * 1024 }
  );
  if (!bodyResult.ok) {
    return NextResponse.json(
      { success: false, stage: "VALIDATING", error: bodyResult.error, message: bodyResult.message },
      { status: bodyResult.status }
    );
  }

  const { url, websiteType, goals } = bodyResult.data;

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

  // 3. Canonical URL Validation & SSRF Guard (Single source of truth)
  const validation = validateAndNormalizeUrl(url);
  if (!validation.isValid || !validation.normalizedUrl || !validation.domain) {
    return NextResponse.json(
      { success: false, stage: "VALIDATING", error: "INVALID_URL", message: validation.error || "That doesn't look like a valid website URL." },
      { status: 400 }
    );
  }

  const canonicalHostname = validation.domain;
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

  const clientIp = antiAbuse.extractClientIp(req);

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

    if (reuseCandidateId) {
      const existing = await getAuditFromFirestore(reuseCandidateId).catch(() => null);
      if (existing && isReportAccessible(existing, authCtx?.uid ?? null)) {
        currentStage = "COMPLETE";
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
  /* 4e. RATE LIMITS — only reached when a NEW analysis will be attempted */
  /* ------------------------------------------------------------------ */
  // In-process limiter = fast pre-check. When Firestore is available, a
  // transactional counter provides the globally consistent production limit.
  const ipCheck = antiAbuse.checkIpLimit(clientIp);
  if (!ipCheck.allowed) {
    return NextResponse.json(
      {
        success: false,
        stage: "VALIDATING",
        error: "RATE_LIMITED",
        message: "You've reached the current audit limit (5 audits per hour). Please try again later.",
        retryAfter: ipCheck.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": ipCheck.retryAfterSeconds.toString() },
      }
    );
  }

  // DISTRIBUTED IDENTITY-AWARE RATE LIMITS (server-authoritative across all
  // Vercel instances — in-memory Maps alone cannot enforce this).
  //   Guests:        5 audits / IP / hour
  //                  + 3 guest audits / IP / 24h (anti cookie-clearing; §4)
  //   Authenticated: 12 audits / UID / hour + 20 audits / IP / hour guard
  //
  // FAILURE POLICY (§12, explicit): the limiter shares Firestore with report
  // persistence. If it is unavailable, audits cannot be persisted either, so
  // we FAIL CLOSED (503) rather than silently disabling protection.
  if (db) {
    const windows: Array<{ key: string; max: number }> = authCtx
      ? [
          { key: rateLimitKey("audit-uid", authCtx.uid), max: 12 },
          { key: rateLimitKey("audit-ip", clientIp), max: 20 },
        ]
      : [{ key: rateLimitKey("audit-ip", clientIp), max: 5 }];
    for (const w of windows) {
      const result = await consumeRateLimit(w.key, w.max, 60 * 60 * 1000);
      if (result === null) {
        console.error("[POST /api/audit] Distributed limiter unavailable — failing closed.");
        return NextResponse.json(
          {
            success: false,
            stage: "VALIDATING",
            error: "RATE_LIMITER_UNAVAILABLE",
            message: "Rankly can't process new audits right now. Please try again shortly.",
          },
          { status: 503 }
        );
      }
      if (!result.allowed) {
        return NextResponse.json(
          {
            success: false,
            stage: "VALIDATING",
            error: "RATE_LIMITED",
            message: "You've reached the current audit limit. Please try again later.",
            retryAfter: result.retryAfterSeconds,
          },
          { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } }
        );
      }
    }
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

  // Atomic 7-day cooldown claim (Firestore transaction). Closes the
  // check-then-write race where two simultaneous requests could both pass a
  // plain read and generate two audits for the same hostname. Reusability of
  // any existing audit is re-validated INSIDE the transaction for THIS
  // requester, so "no valid reusable report" always proceeds to a fresh one.
  let cooldownClaim: Awaited<ReturnType<typeof tryClaimDomainCooldown>> | null = null;
  if (db) {
    try {
      cooldownClaim = await tryClaimDomainCooldown(canonicalHostname, {
        viewerUid: authCtx?.uid ?? null,
      });
    } catch (claimErr) {
      console.error("[POST /api/audit] Cooldown claim failed:", claimErr);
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
      antiAbuse.releaseConcurrency();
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

  // 6. Guest usage limit — exactly ONE successful audit per guest, claimed
  // ATOMICALLY (Firestore transaction on guests/{guestId}) AFTER the cooldown
  // gate, so a DOMAIN_COOLDOWN response never consumes the free attempt.
  // Two simultaneous first requests can never both pass: the second sees the
  // in-flight claim or the finalized usage. The claim is PENDING — converted
  // to real consumption only after fetch + analysis + save + read-back ALL
  // succeed, and released on any failure so failed attempts stay free.
  //
  // ANTI COOKIE-CLEARING (§4): each successful guest audit also consumes one
  // slot from a distributed 3-per-IP-per-24h window keyed on the TRUSTED
  // platform client IP. Clearing cookies/storage therefore cannot mint fresh
  // free audits indefinitely; failed audits are refunded (§2).
  let guestClaimed = false;
  const guestIpKey = rateLimitKey("guest-audit-ip", clientIp);
  if (!authCtx && guestId && db) {
    try {
      const perIp = await consumeRateLimit(guestIpKey, 3, 24 * 60 * 60 * 1000);
      if (perIp === null) {
        console.error("[POST /api/audit] Guest limiter unavailable — failing closed.");
        antiAbuse.releaseConcurrency();
        return NextResponse.json(
          {
            success: false,
            stage: "VALIDATING",
            error: "RATE_LIMITER_UNAVAILABLE",
            message: "Rankly can't process new audits right now. Please try again shortly.",
          },
          { status: 503 }
        );
      }
      if (!perIp.allowed) {
        antiAbuse.releaseConcurrency();
        const res = NextResponse.json(
          {
            success: false,
            stage: "AUTH_REQUIRED",
            error: "GUEST_LIMIT_REACHED",
            message:
              "This network has used its free reports. Create a free Rankly account to continue analyzing websites.",
          },
          { status: 403 }
        );
        attachGuestCookie(res, guestId);
        return res;
      }
    } catch (ipErr) {
      console.error("[POST /api/audit] Guest IP limit check failed:", ipErr);
      antiAbuse.releaseConcurrency();
      return NextResponse.json(
        { success: false, error: "FIRESTORE_ERROR", message: "Please try again shortly." },
        { status: 503 }
      );
    }

    try {
      const claim = await tryClaimGuestAudit(guestId);
      if (!claim.claimed) {
        // The IP daily slot was consumed before the claim; the guest cannot
        // proceed, so restore it — a blocked attempt must never burn quota.
        void refundRateLimit(guestIpKey);
        antiAbuse.releaseConcurrency();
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
      void refundRateLimit(guestIpKey); // claim failed → restore the per-IP daily slot
      antiAbuse.releaseConcurrency();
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

  try {
    // 6. Fetch Website HTML & Server Headers
    // The fetch URL preserves the user's submitted host (e.g. www.example.com);
    // canonicalHostname remains the cooldown/identity key.
    currentStage = "FETCHING_WEBSITE";
    const targetUrl = validation.fetchUrl ?? validation.normalizedUrl;
    const fetchResult = await fetchWebsite(targetUrl);

    // 7. Parallel Probes for robots.txt & sitemap.xml
    const baseUrl = new URL(fetchResult.finalUrl).origin;
    const [robotsTxt, sitemapXml] = await Promise.all([
      fetchAuxiliaryFile(baseUrl, "/robots.txt"),
      fetchAuxiliaryFile(baseUrl, "/sitemap.xml"),
    ]);

    // 8. Cheerio DOM & Signal Parser
    const parsedDoc = parseHtml(fetchResult.html, fetchResult.finalUrl);

    // 9. Page-Type Detection (Deterministic classification)
    const pageType = detectPageType(parsedDoc, fetchResult.finalUrl);

    // 10. SEO, AEO, and GEO Deterministic Analyzers (Page-Type Aware)
    currentStage = "ANALYZING_SIGNALS";
    const checks = analyzeSeo(fetchResult, parsedDoc, robotsTxt, sitemapXml, pageType);

    // 11. Multi-Pillar Strict Scoring Engine with Deductions & Mathematical Breakdown
    const {
      overallScore,
      scoreInterpretation,
      scoreDeductions,
      scoreBreakdown,
      executiveSummary,
      pillars,
      categories,
      aeoSignals,
      geoSignals,
      visibilityRadar,
      summary,
      nextSteps,
    } = calculateIntelligenceScores(checks, parsedDoc, pageType);

    // 12. AI Layer (Gemini with Resilient Fallback + hard budget).
    // The AI call can never consume the whole Vercel runtime: a bounded
    // timeout falls back to deterministic output instead of failing.
    currentStage = "GENERATING_AI_INSIGHTS";
    let aiInsightResult: { aiInsight: SeoAuditReport["aiInsight"]; recommendations: SeoAuditReport["recommendations"] };
    try {
      const AI_BUDGET_MS = 12_000;
      let aiTimer: ReturnType<typeof setTimeout> | undefined;
      const aiTimeout = new Promise<never>((_, reject) => {
        aiTimer = setTimeout(() => reject(new Error("AI_TIMEOUT")), AI_BUDGET_MS);
      });
      try {
        aiInsightResult = await Promise.race([
          analyzeWithGemini(canonicalHostname, overallScore, categories, checks),
          aiTimeout,
        ]);
      } finally {
        if (aiTimer) clearTimeout(aiTimer);
      }
    } catch (aiErr) {
      console.warn(
        "[POST /api/audit] Gemini AI error or timeout (falling back to deterministic):",
        aiErr instanceof Error ? aiErr.message : aiErr
      );
      aiInsightResult = {
        aiInsight: {
          isAvailable: false,
          overview: `Website technical health for ${canonicalHostname} scored ${overallScore}/100. AI synthesis fell back to deterministic rules.`,
          strengths: ["Core web structure analyzed."],
          topPriorities: ["Review technical recommendations."],
        },
        recommendations: [],
      };
    }

    const { aiInsight, recommendations } = aiInsightResult;

    // 13. Build Final Structured Report with Verified Canonical Identity
    const totalImgs = parsedDoc.images.length;
    const missingAltCount = parsedDoc.images.filter((img) => !img.hasAlt).length;
    const now = new Date();
    const formattedDate =
      now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
      " · " +
      now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }) +
      " IST";

    const auditId = generateAuditRef();

    const report: SeoAuditReport = {
      id: auditId,
      url: fetchResult.finalUrl,
      domain: canonicalHostname,
      title: parsedDoc.title || `${canonicalHostname} — Search & AI Visibility Intelligence`,
      pageType,
      timestamp: "Scanned just now",
      formattedDate,
      overallScore,
      scoreInterpretation,
      scoreDeductions,
      scoreBreakdown,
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
    };

    // 14. Persist to durable storage & record 7-day cooldown.
    // Persistence failure must fail the request — never return a success + dead link.
    // Firestore is the authoritative store; the legacy engine is a fallback when
    // Firebase is not configured. The guest audit is consumed ONLY after a
    // successful, verified save.
    currentStage = "SAVING_REPORT";

    // VISIBILITY POLICY (server-authoritative, never client-supplied):
    //   Authenticated user reports → PRIVATE BY DEFAULT (owner-only access,
    //   not publicly enumerable). Guest reports → public but temporary
    //   (7-day expiry, enforced at read time).
    const visibility: AuditVisibility = authCtx ? "private" : "public";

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

    try {
      if (db) {
        await saveAuditToFirestore(report, {
          userId: authCtx?.uid ?? null,
          guestId: authCtx ? null : guestId,
          visibility,
          websiteType: effectiveWebsiteType ?? "saas",
          analysisType: effectiveGoals ?? "all",
        });
        await recordDomainAuditInFirestore(canonicalHostname, auditId, now);
      } else {
        await auditStore.set(report);
        await antiAbuse.recordDomainAudit(canonicalHostname, auditId);
      }
    } catch (persistErr) {
      console.error(`[POST /api/audit] Durable persistence failed for ${auditId}:`, persistErr);
      // Release BOTH claims so neither the domain's 7-day slot nor the
      // guest's free attempt is burned by a persistence failure.
      if (cooldownClaim?.claimed) {
        void releaseDomainClaim(canonicalHostname, cooldownClaim.previous);
      }
      if (guestClaimed) {
        void releaseGuestClaim(guestId!);
        void refundRateLimit(guestIpKey); // failed audit ? restore the per-IP daily slot
      }
      const failRes = NextResponse.json(
        {
          success: false,
          stage: "SAVING_REPORT",
          error: "PERSISTENCE_FAILED",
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
      if (cooldownClaim?.claimed) {
        void releaseDomainClaim(canonicalHostname, cooldownClaim.previous);
      }
      if (guestClaimed) {
        void releaseGuestClaim(guestId!);
        void refundRateLimit(guestIpKey); // failed audit ? restore the per-IP daily slot
      }
      const verifyRes = NextResponse.json(
        {
          success: false,
          stage: "SAVING_REPORT",
          error: "PERSISTENCE_VERIFY_FAILED",
          message:
            "The report was generated but couldn't be verified in storage. Please try again in a moment.",
        },
        { status: 503 }
      );
      if (guestId) attachGuestCookie(verifyRes, guestId);
      return verifyRes;
    }

    // 16. Success — only NOW convert the pending guest claim into real usage,
    // VERIFIED by read-back. A failed finalization must never be reported as a
    // silent success (authoritative consumption state would be uncertain) and
    // must never release the claim or refund quota (that mints a free-audit
    // bypass). The persisted report is NOT deleted: it stays reachable, and
    // same-domain reuse serves it while guest state converges. The response is
    // a recoverable failure that carries the auditId.
    if (guestClaimed && guestId && db) {
      const finalized = await finalizeGuestAudit(guestId, auditId);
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
    // Release ALL claims — failed audits must not permanently burn the
    // domain's cooldown slot, the guest's free attempt, or the guest's
    // per-IP daily allowance.
    if (cooldownClaim?.claimed && db) {
      void releaseDomainClaim(canonicalHostname, cooldownClaim.previous);
    }
    if (guestClaimed && guestId) {
      void releaseGuestClaim(guestId);
      void refundRateLimit(guestIpKey); // failed audit → restore the per-IP daily slot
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

  try {
    const cooldown = await getDomainCooldown(validation.domain);
    if (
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
