import { NextRequest, NextResponse } from "next/server";
import { resolveCertificationState } from "@/lib/certification/records";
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

/**
 * Public, live-verifying SVG badge endpoint.
 * GET /api/badge/[id] (or /api/badge/[id].svg)
 *
 * Query parameters:
 *  - variant: 'compact' | 'standard' | 'detailed' (default: standard)
 *
 * Security & Integrity Guarantees:
 *  1. No client-supplied parameters (scores, domain, certified claims) are accepted.
 *  2. Server authoritatively resolves the identifier against Firestore certifications & audit records.
 *  3. Live eligibility checks re-run on every request (same as certificate verification page).
 *  4. Returns SVG with strict Content-Type and bounded Cache-Control headers.
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { id: rawId } = await params;

  // Strip .svg extension if provided
  let cleanId = typeof rawId === "string" ? rawId.trim() : "";
  if (cleanId.toLowerCase().endsWith(".svg")) {
    cleanId = cleanId.slice(0, -4);
  }

  // Variant parameter
  const searchParams = req.nextUrl.searchParams;
  const variantParam = searchParams.get("variant")?.toLowerCase();
  const variant: BadgeVariant =
    variantParam === "compact" || variantParam === "detailed" ? variantParam : "standard";

  // Strict identifier length & character gate (allow RKL-CERT-..., RKL-..., or domain)
  if (
    !cleanId ||
    cleanId.length > 253 ||
    cleanId.includes("/") ||
    cleanId.includes("\\") ||
    cleanId.includes("..")
  ) {
    console.warn(`[badge:diagnostic] code=BADGE_CERTIFICATE_NOT_FOUND target="${cleanId.slice(0, 32)}"`);
    const fallbackSvg = renderInactiveBadgeSvg({ state: "unavailable", variant });
    return new NextResponse(fallbackSvg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const result = await resolveCertificationState(cleanId);

  if (result.status !== "valid") {
    // Structured server-side diagnostics (never exposed to public SVG)
    if (result.status === "superseded") {
      console.info(`[badge:diagnostic] code=BADGE_CERTIFICATE_SUPERSEDED target="${cleanId}"`);
    } else if (result.status === "expired") {
      console.info(`[badge:diagnostic] code=BADGE_AUDIT_EXPIRED target="${cleanId}"`);
    } else {
      console.info(`[badge:diagnostic] code=BADGE_AUDIT_UNAVAILABLE target="${cleanId}"`);
    }

    const fallbackSvg = renderInactiveBadgeSvg({ state: result.status, variant });
    return new NextResponse(fallbackSvg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        // Bounded caching for expired/superseded/unavailable badges so newly issued certifications propagate promptly
        "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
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

  // Build canonical payload for cryptographic signing. A missing production
  // signing secret fails CLOSED: no certified badge is ever rendered without
  // a real signature — callers get a neutral badge and a retryable 503.
  let signature: string;
  try {
    signature = signBadgePayload(canonicalPayload);
  } catch {
    console.error(`[badge:diagnostic] code=BADGE_SIGNING_UNAVAILABLE cert="${cert.certificateId}"`);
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
    console.error(`[badge:diagnostic] code=BADGE_RENDER_FAILURE cert="${cert.certificateId}"`);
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
      // Certified badges cached for 1 hour with 24-hour stale-while-revalidate window
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
