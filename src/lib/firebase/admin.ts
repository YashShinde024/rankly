import "server-only";

/**
 * Firebase Admin SDK — server-only singleton.
 *
 * Credentials come from environment variables (never NEXT_PUBLIC_*):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 *
 * The private key may contain literal "\n" sequences (common when pasted into
 * Vercel env vars); they are converted to real newlines here.
 */

import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { DecodedIdToken } from "firebase-admin/auth";

export interface AuthContext {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  provider: string;
}

function readPrivateKey(): string | undefined {
  const raw = process.env.FIREBASE_PRIVATE_KEY;
  if (!raw) return undefined;
  let key = raw.trim();
  // Some platforms wrap the value in literal quotes when pasted — strip them.
  if (key.startsWith('"') && key.endsWith('"')) key = key.slice(1, -1);
  if (key.startsWith("'") && key.endsWith("'")) key = key.slice(1, -1);
  // Handle both literal "\n" sequences (Vercel env vars) and real newlines.
  return key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
}

/** Which admin env vars are present (names only — never values). */
function missingAdminVars(): string[] {
  const missing: string[] = [];
  if (!process.env.FIREBASE_PROJECT_ID) missing.push("FIREBASE_PROJECT_ID");
  if (!process.env.FIREBASE_CLIENT_EMAIL) missing.push("FIREBASE_CLIENT_EMAIL");
  if (!process.env.FIREBASE_PRIVATE_KEY) missing.push("FIREBASE_PRIVATE_KEY");
  return missing;
}

export function isAdminConfigured(): boolean {
  return missingAdminVars().length === 0;
}

/**
 * True on Vercel production deployments. In production, Firestore is the ONLY
 * acceptable persistence layer — legacy Blob/KV/filesystem fallbacks exist for
 * local development convenience and pre-Firebase read compatibility only.
 */
export function isProductionDeployment(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.NEXT_PHASE === "phase-production-build";
}

let configLogged = false;
function logConfigOnce() {
  if (configLogged) return;
  configLogged = true;
  const missing = missingAdminVars();
  if (missing.length > 0) {
    console.warn(
      `[firebase/admin] Admin SDK DISABLED — missing env vars: ${missing.join(", ")}. ` +
        "Protected endpoints will return 401 and audits will use the legacy fallback store. " +
        "Set these in Vercel → Settings → Environment Variables."
    );
  } else {
    console.log("[firebase/admin] Admin SDK configured.");
  }
}

function getAdminApp(): App | null {
  logConfigOnce();
  if (!isAdminConfigured()) return null;

  try {
    if (getApps().length > 0) {
      return getApps()[0];
    }
    // Singleton — initializeApp is guarded by getApps() above.
    return initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: readPrivateKey(),
      }),
      projectId: process.env.FIREBASE_PROJECT_ID,
    });
  } catch (err) {
    console.error(
      "[firebase/admin] Failed to initialize Admin SDK. Check FIREBASE_PRIVATE_KEY format:",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

/** Firestore instance, or null when Firebase is not configured (legacy fallback). */
export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  try {
    return getFirestore(app);
  } catch (err) {
    console.error("[firebase/admin] Failed to get Firestore:", err);
    return null;
  }
}

/**
 * Verify a Firebase ID token from an Authorization: Bearer header value.
 * Returns the auth context or null when absent/invalid.
 */
export async function verifyAuthToken(authHeader: string | null): Promise<AuthContext | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const app = getAdminApp();
  if (!app) {
    // Admin SDK unavailable — cannot verify ANY token. This is the root cause
    // of production 401s when FIREBASE_* env vars are missing on Vercel.
    console.warn("[firebase/admin] Token verification skipped: Admin SDK not configured.");
    return null;
  }

  try {
    const { getAuth } = await import("firebase-admin/auth");
    const decoded: DecodedIdToken = await getAuth(app).verifyIdToken(token, true);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: decoded.name ?? null,
      picture: decoded.picture ?? null,
      provider:
        decoded.firebase?.sign_in_provider === "google.com"
          ? "google.com"
          : (decoded.firebase?.sign_in_provider ?? "password"),
    };
  } catch (err) {
    console.warn(
      "[firebase/admin] ID token verification failed:",
      err instanceof Error
        ? `${(err as { code?: string }).code ?? "unknown"} ${err.message}`
        : err
    );
    return null;
  }
}
