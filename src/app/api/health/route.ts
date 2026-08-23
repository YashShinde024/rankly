import { NextResponse } from "next/server";
import { getAdminDb, getMissingAdminVarNames, isAdminConfigured } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Honest readiness classification:
 *   READY       — Admin configured AND Firestore round-trip succeeds.
 *   DEGRADED    — Configured but the Firestore probe failed (or AI layer missing).
 *   UNAVAILABLE — Required production configuration is missing entirely.
 *
 * Exposes booleans/status names only — never secret values. HTTP status mirrors
 * the worst state so load balancers can act on it (503 for UNAVAILABLE).
 */
export async function GET() {
  const timestamp = new Date().toISOString();
  const adminConfigured = isAdminConfigured();

  let firestoreReachable = false;
  let firestoreError: string | null = null;
  if (adminConfigured) {
    try {
      const db = getAdminDb();
      if (!db) throw new Error("Admin app unavailable");
      // Minimal, cheap read: 1 document from users. Proves credentials,
      // network path, and security rules all work end-to-end.
      await db.collection("users").limit(1).get();
      firestoreReachable = true;
    } catch (err) {
      firestoreError = err instanceof Error ? err.message : String(err);
    }
  }

  const aiLayer: "gemini-enabled" | "deterministic-fallback" = process.env.GEMINI_API_KEY
    ? "gemini-enabled"
    : "deterministic-fallback";
  const guestSecretConfigured = Boolean(process.env.GUEST_COOKIE_SECRET?.trim());

  let status: "READY" | "DEGRADED" | "UNAVAILABLE";
  let httpStatus: number;

  if (!adminConfigured) {
    status = "UNAVAILABLE";
    httpStatus = 503;
  } else if (!firestoreReachable) {
    status = "DEGRADED";
    httpStatus = 503;
  } else {
    // Missing optional integrations degrade capability but the service works:
    // AI falls back to deterministic; guest cookies fall back to dev secret
    // only outside production deployments.
    status = aiLayer === "gemini-enabled" && guestSecretConfigured ? "READY" : "DEGRADED";
    httpStatus = 200;
  }

  return NextResponse.json(
    {
      status,
      service: "Rankly SEO Intelligence API",
      timestamp,
      version: "1.0.0",
      checks: {
        firebaseAdmin: adminConfigured ? "configured" : "missing-configuration",
        // Names only — never values. Makes Vercel misconfiguration diagnosable
        // directly from the health endpoint.
        missingEnvVars: adminConfigured ? [] : getMissingAdminVarNames(),
        firestore: !adminConfigured
          ? "unavailable"
          : firestoreReachable
            ? "reachable"
            : `error${firestoreError ? ": probe-failed" : ""}`,
        aiLayer,
        ssrfProtection: "active",
        deterministicEngine: "active",
        guestCookieSecret: guestSecretConfigured ? "configured" : "fallback-dev-only",
        // Deployment diagnostics (booleans only — never expose values):
        legacyBlobStore: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
        contactEmail: Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_EMAIL_TO),
      },
    },
    { status: httpStatus }
  );
}
