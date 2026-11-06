/**
 * Explicit route allowlist and exclusion policies for advertising.
 *
 * Excluded routes:
 * - /login
 * - /signup
 * - /forgot-password
 * - /onboarding
 * - /account (and all nested /account/* routes)
 * - /certificate (and all nested /certificate/* routes)
 * - /verified
 * - /my-reports
 * - /api (and all nested /api/* routes)
 *
 * Allowed routes:
 * - / (homepage)
 * - /website-analyzer, /seo-analyzer, /aeo-analyzer, /geo-analyzer
 * - /seo-audit, /aeo-audit, /geo-audit, /ai-visibility
 * - /blog, /blog/[slug]
 * - /resources, /resources/[category]/[slug], /resources/library/[id]
 * - /audit/[id], /audit/[id]/details (only after report completion, never in loading/error/intermediate states)
 * - /about, /how-it-works, /contact, /legal
 */

export const EXCLUDED_EXACT_ROUTES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/onboarding",
  "/account",
  "/account/deletion-pending",
  "/account/reactivate",
  "/my-reports",
  "/verified",
]);

export const EXCLUDED_ROUTE_PREFIXES = [
  "/account/",
  "/certificate/",
  "/api/",
  "/_next/",
] as const;

/**
 * Checks whether a given pathname is permitted to display advertising.
 */
export function isAdPermittedOnRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;

  // Clean trailing slashes (except root)
  const normalized = pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname;

  if (EXCLUDED_EXACT_ROUTES.has(normalized)) {
    return false;
  }

  for (const prefix of EXCLUDED_ROUTE_PREFIXES) {
    if (normalized.startsWith(prefix)) {
      return false;
    }
  }

  // Exact certificate path
  if (normalized === "/certificate") {
    return false;
  }

  return true;
}

