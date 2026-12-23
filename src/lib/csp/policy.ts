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
 *      Next.js chunk loading is covered by propagation instead of a host allowlist.
 *
 * RESOURCE ORIGINS:
 * `default-src 'self'` deliberately provides a restrictive baseline. The
 * handful of cross-origin resources Rankly itself uses are enumerated below:
 * Firebase Auth's documented identity/token APIs and auth relay.
 * No Google image origins remain allowlisted: provider avatars never render
 * (custom uploads or deterministic initials) and the onboarding favicon is
 * a local monogram. Firebase client Firestore is not used by the
 * UI (all report reads go through Rankly APIs), so it is intentionally not
 * included.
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

/** Exact Adsterra ad serving and creative delivery origins used by the advertising system. */
export const ADSTERRA_ORIGINS = [
  "https://bicea.org",
  "https://static.nresystems.com",
  "https://cdn.storageimagedisplay.com",
  "https://mamshirt.com",
] as const;

/** Request header Proxy uses to hand the nonce to server components. */
export const CSP_NONCE_HEADER = "x-nonce";

/** Internal request header set by Proxy; never trusted from the browser. */
export const CSP_PATHNAME_HEADER = "x-rankly-pathname";

/**
 * Builds the Content-Security-Policy header value for one dynamic request.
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
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");

  return assembleCspHeader(scriptSrc);
}

/**
 * Builds a strict, build-time hash-based Content-Security-Policy header value
 * for statically prerendered public pages.
 *
 * Uses SHA-256 hashes of the exact inline runtime scripts emitted into the
 * prerendered HTML and same-origin scripts. strict-dynamic would suppress
 * self and block parser-inserted Next.js chunks without nonce or SRI.
 */
export function buildStaticContentSecurityPolicy(
  scriptHashes: readonly string[],
  isDev = false
): string {
  const uniqueHashes = Array.from(new Set(scriptHashes)).filter((h) =>
    /^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/.test(h)
  );
  const scriptSrc = [
    "'self'",
    ...uniqueHashes.map((h) => `'${h}'`),
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");

  return assembleCspHeader(scriptSrc);
}

function assembleCspHeader(scriptSrc: string): string {
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // React inline style attributes (style={{…}}) and Next.js inline <style>
    // require 'unsafe-inline' for styles. Only script-src is nonce/hash-gated.
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${FIREBASE_AUTH_CONNECT_ORIGINS.join(" ")} ${ADSTERRA_ORIGINS.join(" ")}`,
    // Avatars are custom uploads or deterministic initials; ad creatives may load images from bicea.org
    `img-src 'self' blob: data: ${ADSTERRA_ORIGINS.join(" ")}`,
    "font-src 'self'",
    `frame-src 'self' ${FIREBASE_AUTH_FRAME_ORIGINS.join(" ")} ${ADSTERRA_ORIGINS.join(" ")}`,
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
