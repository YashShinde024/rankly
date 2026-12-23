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
  emailVerified?: boolean;
  /**
   * Time of the user's last sign-in (ms epoch, from the verified token's
   * auth_time claim). Server-side proof of a RECENT login for destructive
   * account actions — client-supplied confirmation flags are never trusted.
   */
  authTime: number;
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

/** Names of the admin env vars that are NOT configured (never their values). */
export function getMissingAdminVarNames(): string[] {
  return missingAdminVars();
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
/** Captured initialization failure so verification can distinguish case C. */
let initError: Error | null = null;
function logConfigOnce() {
  if (configLogged) return;
  configLogged = true;
  const missing = missingAdminVars();
  if (missing.length > 0) {
    console.warn(
      `[firebase/admin] Admin SDK DISABLED — missing env vars: ${missing.join(", ")}. ` +
        "Set these in Vercel → Settings → Environment Variables."
    );
  } else {
    console.log("[firebase/admin] Admin SDK configured.");
  }
}

function getAdminApp(): App | null {
  logConfigOnce();
  if (!isAdminConfigured()) {
    initError = new Error(
      `Missing server env vars: ${missingAdminVars().join(", ")}`
    );
    return null;
  }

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
    initError = err instanceof Error ? err : new Error(String(err));
    console.error(
      "[firebase/admin] Failed to initialize Admin SDK. Check FIREBASE_PRIVATE_KEY format:",
      initError.message
    );
    return null;
  }
}

let cachedDb: Firestore | null = null;
let cachedDbApp: App | null = null;

/** Firestore instance (cached singleton), or null when Firebase is not configured. */
export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  if (cachedDb && cachedDbApp === app) return cachedDb;
  try {
    cachedDb = getFirestore(app);
    cachedDbApp = app;
    return cachedDb;
  } catch (err) {
    console.error("[firebase/admin] Failed to get Firestore:", err);
    return null;
  }
}

/**
 * Thrown when the Admin SDK itself cannot initialize or load (missing env
 * vars, bad credentials, ESM/CJS runtime failure) — a SERVER problem that
 * must surface as 503, never as a user-facing 401.
 */
export class FirebaseAdminUnavailableError extends Error {
  readonly code = "FIREBASE_ADMIN_UNAVAILABLE";
  constructor(cause: unknown) {
    super(
      "Firebase Admin SDK is unavailable: " +
        (cause instanceof Error ? cause.message : String(cause))
    );
    this.name = "FirebaseAdminUnavailableError";
  }
}

/**
 * Three-state token verification:
 *   A. No/blank Authorization header → returns null (unauthenticated, 401)
 *   B. Present but invalid/expired token → returns null (401)
 *   C. Admin infrastructure cannot initialize/load → THROWS
 *      FirebaseAdminUnavailableError (routes must answer 503)
 *
 * Routes wrap calls in try/catch and translate case C — a configuration or
 * runtime failure must never be masked as an invalid user credential.
 */
export async function verifyAuthToken(authHeader: string | null): Promise<AuthContext | null> {
  // A. Unauthenticated
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const app = getAdminApp();

  // C. Infrastructure/configuration unavailable
  if (!app) {
    const cause = initError ?? new Error("Admin SDK not configured (check server env vars)");
    console.error("[firebase/admin] Verification unavailable:", cause.message);
    throw new FirebaseAdminUnavailableError(cause);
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
      emailVerified: Boolean(decoded.email_verified),
      // auth_time = when the user last authenticated (seconds → ms).
      authTime: typeof decoded.auth_time === "number" ? decoded.auth_time * 1000 : 0,
    };
  } catch (err) {
    // C. If loading the auth module itself failed (runtime/bundling issue),
    // that is infrastructure — not an invalid token.
    const msg = err instanceof Error ? err.message : String(err);
    if (
      /ERR_REQUIRE_ESM|ERR_MODULE_NOT_FOUND|Cannot find (module|package)/i.test(msg) ||
      !(err instanceof Error)
    ) {
      console.error("[firebase/admin] Auth module load/runtime failure:", msg);
      throw new FirebaseAdminUnavailableError(err);
    }

    // B. Invalid / expired / malformed token → caller answers 401.
    console.warn(
      "[firebase/admin] ID token verification failed:",
      `${(err as { code?: string }).code ?? "unknown"} ${msg}`
    );
    return null;
  }
}

/**
 * Permanently delete the Firebase Auth account for a VERIFIED uid.
 * Server-side only — the UID always comes from a previously verified ID
 * token, never from request input. Idempotent-friendly: deleting an already
 * deleted user resolves to false rather than throwing.
 *
 * Returns true when the auth account was removed; false when the account did
 * not exist. Infrastructure failures throw FirebaseAdminUnavailableError;
 * other failures (e.g. transient backend errors) propagate to the caller.
 */
export async function deleteAuthAccount(uid: string): Promise<boolean> {
  const app = getAdminApp();
  if (!app) {
    const cause = initError ?? new Error("Admin SDK not configured");
    console.error("[firebase/admin] Auth deletion unavailable:", cause.message);
    throw new FirebaseAdminUnavailableError(cause);
  }
  try {
    const { getAuth } = await import("firebase-admin/auth");
    await getAuth(app).deleteUser(uid);
    return true;
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (code === "auth/user-not-found") return false;
    if (/ERR_REQUIRE_ESM|ERR_MODULE_NOT_FOUND|Cannot find (module|package)/i.test(err instanceof Error ? err.message : "")) {
      throw new FirebaseAdminUnavailableError(err);
    }
    throw err;
  }
}
