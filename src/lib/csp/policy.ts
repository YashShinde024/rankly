/**
 * Central Content-Security-Policy builder (single source of truth).
 *
 * WHY A PER-REQUEST NONCE (src/proxy.ts):
 * The App Router streams inline runtime scripts (self.__next_f.push(…)) whose
 * content differs per request/build — they cannot be hashed statically. A
 * static `script-src 'self' …` therefore blocks every inline script, which
 * breaks hydration (React error #418) and neutralises all JSON-LD structured
 * data. The Next.js-documented strategy is a per-request nonce issued by
 * Proxy (formerly middleware) plus 'strict-dynamic':
 *
 *   1. Proxy generates the nonce and sets it in the CSP header (request AND
 *      response) — see src/proxy.ts.
 *   2. Next.js parses the CSP header during rendering and attaches the nonce
 *      to its own inline runtime scripts automatically.
 *   3. Custom inline scripts (JSON-LD structured data) receive the nonce via
 *      a `nonce` attribute read from headers() in the server component.
 *   4. 'strict-dynamic' lets scripts injected by already-trusted scripts run:
 *      Next.js chunk loading AND Monetag's runtime-injected child scripts
 *      (whose hosts are rotating/obfuscated and cannot be enumerated) are
 *      covered by propagation instead of a host allowlist.
 *
 * RESOURCE ORIGINS:
 * `default-src 'self'` deliberately provides a restrictive baseline. The
 * handful of cross-origin resources Rankly itself uses are enumerated below:
 * Firebase Auth's documented identity/token APIs and auth relay, Google
 * provider avatars/favicons, and the Monetag entry script. Firebase client
 * Firestore is not used by the UI (all report reads go through Rankly APIs),
 * so it is intentionally not included.
 *
 * CLOUDFLARE INSIGHTS:
 * static.cloudflareinsights.com/beacon.min.js is injected at the edge by the
 * Cloudflare zone's Web Analytics automatic setup — it is NOT part of this
 * codebase. Under 'strict-dynamic' an edge-injected script without our nonce
 * is blocked by design (host allowlists are ignored when strict-dynamic is
 * present), so no origin is allowlisted here. If the beacon is unwanted,
 * disable it in the Cloudflare dashboard (Web Analytics → automatic setup).
 * If it IS wanted, it must be self-integrated with a nonce'd <Script> after
 * disabling the edge auto-injection to avoid duplicates.
 */
import "server-only";

export { isMonetagAllowedPath } from "@/lib/monetag/routes";

/** Monetag tag host — kept as a legacy-parser fallback; modern browsers rely on nonce + strict-dynamic propagation. */
export const MONETAG_SCRIPT_ORIGIN = "https://nap5k.com";

/**
 * Exact provider endpoints observed in production-browser CSP reports while
 * the configured Monetag tag initialized:
 * - fleraprt.com: Monetag logging / telemetry connections (connect-src only)
 * - aichouphaugn.com: Monetag creative image delivery (img-src) and runtime connection (connect-src)
 *
 * Dynamic provider scripts remain covered by the nonce + strict-dynamic model.
 * These are provider origins observed for the active zone during production verification.
 */
export const MONETAG_CONNECT_ORIGINS = [
  "https://my.rtmark.net",
  "https://jhnwr.com",
  "https://fleraprt.com",
  "https://aichouphaugn.com",
] as const;

export const MONETAG_IMAGE_ORIGINS = [
  "https://aichouphaugn.com",
] as const;

/** Exact Firebase/Google origins used by the enabled web-auth flows. */
export const FIREBASE_AUTH_CONNECT_ORIGINS = [
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://firebaseinstallations.googleapis.com",
  "https://firebase.googleapis.com",
] as const;

export const FIREBASE_AUTH_FRAME_ORIGINS = [
  // Default authDomain in src/lib/firebase/client.ts. Deployments that
  // override NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN must add that exact origin here
  // as part of the deployment configuration review.
  "https://rankly-752d1.firebaseapp.com",
] as const;

export const GOOGLE_IMAGE_ORIGINS = [
  // Firebase Google-provider photo URLs and the onboarding favicon preview.
  "https://lh3.googleusercontent.com",
  "https://www.google.com",
] as const;

/** Request header Proxy uses to hand the nonce to server components. */
export const CSP_NONCE_HEADER = "x-nonce";

/** Internal request header set by Proxy; never trusted from the browser. */
export const CSP_PATHNAME_HEADER = "x-rankly-pathname";

/**
 * Builds the CSP header value for one request.
 *
 * @param nonce  per-request base64 nonce (unpredictable, single-use)
 * @param isDev  development builds need 'unsafe-eval' (React dev overlays use
 *               eval to reconstruct server-side error stacks). Production
 *               React/Next.js never use eval.
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    // Legacy-parser fallback only — ignored by spec-compliant browsers that
    // implement strict-dynamic (CSP3).
    MONETAG_SCRIPT_ORIGIN,
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // React inline style attributes (style={{…}}) and Next.js inline <style>
    // require 'unsafe-inline' for styles. Only script-src is nonce-gated.
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${[
      ...FIREBASE_AUTH_CONNECT_ORIGINS,
      ...MONETAG_CONNECT_ORIGINS,
    ].join(" ")}`,
    `img-src 'self' blob: data: ${[
      ...GOOGLE_IMAGE_ORIGINS,
      ...MONETAG_IMAGE_ORIGINS,
    ].join(" ")}`,
    "font-src 'self'",
    `frame-src 'self' ${FIREBASE_AUTH_FRAME_ORIGINS.join(" ")}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
    // Violation telemetry — sanitized origin-only logging (see the route).
    "report-uri /api/csp-report",
  ].join("; ");
}
