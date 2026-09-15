import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedCertificate } from "@/lib/certification/resolver";
import {
  BADGE_VERSION,
  CanonicalBadgePayload,
  signBadgePayload,
} from "@/lib/certification/badge-signature";
import {
  BadgeVariant,
  renderCertifiedBadgeSvg,
  renderInactiveBadgeSvg,
} from "@/lib/certification/badge-svg";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

function safeDiagnosticIdentifier(value: string): string {
  return value.replace(/[\x00-\x1F\x7F]/g, "?").slice(0, 64);
}

/**
 * Public, live-verifying SVG badge endpoint.
 * GET /api/badge/[id] (or /api/badge/[id].svg)
 *
 * Accepts a certificate ID (current 16-hex or issued legacy 8-hex), audit ID (RKL-…), or
 * canonical domain — all resolved through the ONE canonical resolver
 * (resolveVerifiedCertificate), the same pipeline as /certificate/[id].
 *
 * Explicit response state machine (no 200-masquerading):
 *   valid      → 200 certified SVG (bounded cache + revalidation)
 *   expired    → 410 expired SVG fallback (very short cache)
 *   superseded → 409 superseded SVG fallback (very short cache)
 *   not found / private / mismatch / ineligible / bad version → 404 + fallback
 *   signing misconfigured → 503 + neutral fallback, no-store
 *   render failure → 500 + neutral fallback, no-store
 *
 * Error bodies remain valid SVGs so <img> embeds render a neutral state,
 * but the HTTP status is explicit so fetch-based callers (preview,
 * download) can distinguish VALID from failure.
 *
 * Security & Integrity Guarantees:
 *  1. No client-supplied parameters (scores, domain, certified claims) accepted.
 *  2. Server authoritatively resolves via resolveVerifiedCertificate.
 *  3. Live eligibility re-runs on every request (canonical policy only).
 *  4. HMAC signing fails closed in production without BADGE_SIGNING_SECRET.
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { id: rawId } = await params;

  // Canonical normalization (handles .svg suffix, case, domains with
  // protocol/trailing slash) lives in the resolver — the route only
  // pre-screens transport-level garbage before delegating.
  const cleanId = typeof rawId === "string" ? rawId.trim() : "";

  // Variant parameter
  const searchParams = req.nextUrl.searchParams;
  const variantParam = searchParams.get("variant")?.toLowerCase();
  const variant: BadgeVariant =
    variantParam === "compact" || variantParam === "detailed" ? variantParam : "standard";

  // Strict transport gate: length + traversal only. Identifier SHAPE
  // validation (cert/audit/domain) is the resolver's job so the route and
  // the certificate page can never diverge.
  if (
    !cleanId ||
    cleanId.length > 253 ||
    cleanId.includes("\\") ||
    cleanId.includes("..")
  ) {
    console.warn(`[badge:diagnostic] code=CERTIFICATE_NOT_FOUND cert="${safeDiagnosticIdentifier(cleanId)}"`);
    const fallbackSvg = renderInactiveBadgeSvg({ state: "unavailable", variant });
    return new NextResponse(fallbackSvg, {
      status: 404,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const result = await resolveVerifiedCertificate(cleanId);

  if (result.status !== "valid") {
    // Structured server-side diagnostics (never exposed in the public SVG).
    console.info(`[badge:diagnostic] code=${result.diagnostic} cert="${safeDiagnosticIdentifier(cleanId)}"`);
    const fallbackSvg = renderInactiveBadgeSvg({ state: result.badgeState, variant });
    const cacheControl =
      result.httpStatus === 410 || result.httpStatus === 409
        ? "public, max-age=60, s-maxage=60"
        : "public, max-age=30, s-maxage=30";
    return new NextResponse(fallbackSvg, {
      status: result.httpStatus,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": cacheControl,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const cert = result.view;

  // Build canonical payload for cryptographic signing
  const canonicalPayload: CanonicalBadgePayload = {
    certificateId: cert.certificateId,
    domain: cert.domain,
    overallScore: cert.overallScore,
    seoScore: cert.seoScore,
    aeoScore: cert.aeoScore,
    geoScore: cert.geoScore,
    issuedAt: cert.certifiedAt,
    scoreVersion: cert.scoreVersion,
    verificationVersion: cert.verificationVersion,
    badgeVersion: BADGE_VERSION,
  };

  // A missing production signing secret fails CLOSED: no certified badge is
  // ever rendered without a real signature — callers get a neutral badge
  // with an explicit retryable 503 (never a 200 masquerading as valid).
  let signature: string;
  try {
    signature = signBadgePayload(canonicalPayload);
  } catch {
    console.error(`[badge:diagnostic] code=SIGNING_SECRET_MISSING cert="${cert.certificateId}"`);
    const fallbackSvg = renderInactiveBadgeSvg({ state: "unavailable", variant });
    return new NextResponse(fallbackSvg, {
      status: 503,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  let svg: string;
  try {
    svg = renderCertifiedBadgeSvg({
      cert,
      signature,
      variant,
    });
  } catch {
    console.error(`[badge:diagnostic] code=BADGE_RENDER_FAILED cert="${cert.certificateId}"`);
    const fallbackSvg = renderInactiveBadgeSvg({ state: "unavailable", variant });
    return new NextResponse(fallbackSvg, {
      status: 500,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // Certified badges: short bounded cache + revalidation so a newly
      // invalidated certificate stops rendering certified promptly, while
      // still caching the hot path.
      "Cache-Control": "public, max-age=300, s-maxage=300, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
