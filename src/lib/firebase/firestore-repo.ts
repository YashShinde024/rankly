import { createHash } from "crypto";
import "server-only";

/**
 * Firestore-backed audit repository (authoritative production store).
 *
 * Collections:
 *   audits/{auditId}      — full report + index card, visibility, ownership
 *   domains/{hostname}    — 7-day public cooldown source of truth
 *   guests/{guestId}      — guest free-audit consumption
 *   users/{uid}           — profiles
 *
 * When Firebase is not configured (local dev without env vars), callers fall
 * back to the legacy persistence engine so nothing breaks.
 */

import { getAdminDb } from "./admin";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { extractCanonicalHostname } from "@/lib/url";
import type { SeoAuditReport } from "@/types/audit";
import { DEMO_AUDIT } from "@/lib/demo-data";

export const DOMAIN_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export type AuditVisibility = "public" | "private";

/**
 * Thrown when Firestore itself is unavailable (Admin SDK not configured or the
 * app failed to initialize). Routes translate this into an explicit 503 — it
 * must NEVER be collapsed into an empty result (200 + [] / null profile).
 */
export class FirestoreUnavailableError extends Error {
  readonly code = "FIRESTORE_UNAVAILABLE";
  constructor(message = "Firestore is not available on this deployment") {
    super(message);
    this.name = "FirestoreUnavailableError";
  }
}

function requireDb(): Firestore {
  const db = getAdminDb();
  if (!db) throw new FirestoreUnavailableError();
  return db;
}

/** Guest reports expire 7 days after creation (see TTL note in FIREBASE-SETUP.md). */
export const GUEST_REPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuditIndexCard {
  hostname: string;
  pageTitle: string;
}

export interface AuditDoc {
  auditId: string;
  auditCode: string; // RKL-XXXXXX
  hostname: string;
  canonicalUrl: string | null;
  pageTitle: string;

  scores: {
    overall: number;
    seo: number;
    aeo: number;
    geo: number;
  };

  reportData: SeoAuditReport;
  card: AuditIndexCard;

  createdAt: FirebaseFirestore.FieldValue; // serverTimestamp sentinel on write
  updatedAt: FirebaseFirestore.FieldValue;
  nextAllowedAt: Date;

  userId: string | null;
  guestId?: string | null;

  visibility: AuditVisibility;
  analysisType: string; // goals: all|seo|aeo|geo
  websiteType: string;

  /** Guest-only hard expiration timestamp. */
  expiresAt?: Date | null;
}

/** Normalize an incoming id to the canonical RKL-XXXXXX document key. */
export function normalizeFirestoreAuditId(idOrDomain: string): string {
  const clean = decodeURIComponent(idOrDomain).trim();
  if (/^rkl-[0-9a-f]+$/i.test(clean)) return clean.toUpperCase();
  return clean.toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Audits                                                             */
/* ------------------------------------------------------------------ */

function toCard(report: SeoAuditReport): AuditIndexCard {
  return {
    hostname: extractCanonicalHostname(report.domain),
    pageTitle: report.title || `${report.domain} — Visibility Intelligence`,
  };
}

export async function saveAuditToFirestore(
  report: SeoAuditReport,
  opts: {
    userId: string | null;
    guestId?: string | null;
    visibility: AuditVisibility;
    websiteType: string;
    analysisType: string;
  }
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");

  const now = new Date();
  const docRef = db.collection("audits").doc(report.id);

  await docRef.set({
    auditId: report.id,
    auditCode: report.id,
    hostname: extractCanonicalHostname(report.domain),
    canonicalUrl: report.url ?? null,
    pageTitle: report.title ?? "",
    scores: {
      overall: report.overallScore,
      seo: report.pillars.seo.score,
      aeo: report.pillars.aeo.score,
      geo: report.pillars.geo.score,
    },
    reportData: JSON.parse(JSON.stringify(report)), // strip undefined for Firestore
    card: toCard(report),
    createdAt: now,
    updatedAt: now,
    nextAllowedAt: new Date(now.getTime() + DOMAIN_COOLDOWN_MS),
    userId: opts.userId,
    guestId: opts.guestId ?? null,
    visibility: opts.visibility,
    analysisType: opts.analysisType,
    websiteType: opts.websiteType,

    // Guest reports are temporary: hard expiration is enforced at read time,
    // while physical deletion is handled asynchronously by a Firestore TTL
    // policy on this field (see FIREBASE-SETUP.md).
    ...(opts.userId
      ? {}
      : { expiresAt: new Date(now.getTime() + GUEST_REPORT_TTL_MS), retention: "guest-7d" }),
  });
}

export interface FetchedAudit {
  report: SeoAuditReport;
  userId: string | null;
  visibility: AuditVisibility;
  /** Authoritative Firestore createdAt (ms epoch) — the canonical report date. */
  createdAtMs: number;
  updatedAtMs: number;
}

export async function getAuditFromFirestore(idOrDomain: string): Promise<FetchedAudit | null> {
  if (idOrDomain.toLowerCase() === "demo") {
    return {
      report: DEMO_AUDIT,
      userId: null,
      visibility: "public",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  }

  const db = requireDb();

  const auditId = normalizeFirestoreAuditId(idOrDomain);
  let snap = await db.collection("audits").doc(auditId).get();

  // Fall back to hostname lookup (legacy URLs may use a bare domain)
  if (!snap.exists) {
    const hostname = extractCanonicalHostname(idOrDomain);
    if (hostname && hostname.includes(".")) {
      const byDomain = await db
        .collection("audits")
        .where("hostname", "==", hostname)
        .limit(5)
        .get();
      if (!byDomain.empty) {
        // Pick the most recent of the matches (no composite index needed).
        let best = byDomain.docs[0];
        for (const d of byDomain.docs) {
          if ((d.data().createdAt?.toMillis?.() ?? 0) > (best.data().createdAt?.toMillis?.() ?? 0)) {
            best = d;
          }
        }
        snap = best;
      }
    }
  }

  if (!snap.exists) return null;

  const data = snap.data() as Partial<AuditDoc> & { reportData?: SeoAuditReport };
  if (!data.reportData) return null;

  // Guest reports hard-expire after 7 days — unavailable even before the
  // asynchronous TTL policy physically removes the document.
  const expiresMs = data.expiresAt instanceof Date ? data.expiresAt.getTime() : (data.expiresAt as unknown as { toMillis?: () => number })?.toMillis?.() ?? null;
  if (!data.userId && expiresMs && expiresMs < Date.now()) {
    return null;
  }

  const createdAtMs =
    data.createdAt instanceof Date
      ? data.createdAt.getTime()
      : (data.createdAt as unknown as { toMillis?: () => number })?.toMillis?.() ?? 0;
  const updatedAtMs =
    data.updatedAt instanceof Date
      ? data.updatedAt.getTime()
      : (data.updatedAt as unknown as { toMillis?: () => number })?.toMillis?.() ?? createdAtMs;

  return {
    report: data.reportData,
    userId: data.userId ?? null,
    visibility: data.visibility === "private" ? "private" : "public",
    createdAtMs,
    updatedAtMs,
  };
}

/** All audits owned by a user (for My Audits). */
export async function getUserAudits(uid: string): Promise<
  Array<{
    auditId: string;
    hostname: string;
    pageTitle: string;
    scores: AuditDoc["scores"];
    createdAtMs: number;
  }>
> {
  const db = requireDb();

  try {
    // Single-field filter (no composite index required); sorted in-process.
    const snapshot = await db.collection("audits").where("userId", "==", uid).limit(200).get();

    const out: Array<{
      auditId: string;
      hostname: string;
      pageTitle: string;
      scores: AuditDoc["scores"];
      createdAtMs: number;
    }> = [];

    snapshot.forEach((doc) => {
      const d = doc.data();
      out.push({
        auditId: d.auditId ?? doc.id,
        hostname: d.hostname ?? d.card?.hostname ?? "",
        pageTitle: d.card?.pageTitle ?? d.pageTitle ?? "",
        scores: {
          overall: d.scores?.overall ?? 0,
          seo: d.scores?.seo ?? 0,
          aeo: d.scores?.aeo ?? 0,
          geo: d.scores?.geo ?? 0,
        },
        createdAtMs: d.createdAt?.toMillis?.() ?? 0,
      });
    });

    out.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return out.slice(0, 100);
  } catch (err) {
    console.error("[firebase/audits] getUserAudits failed:", err);
    throw err;
  }
}

/**
 * Link guest-created audits to a newly authenticated user (cookie-verified).
 * Safety rules (Step 3 §9/§10):
 *   - EXPIRED guest reports are never linked — they stay on the 7-day guest
 *     retention path and are left for the TTL policy / read-time expiry.
 *   - Linked reports lose their guest expiry entirely (authenticated
 *     retention policy): expiresAt and retention markers are removed.
 *   - guestId is cleared so the report can never be re-linked or re-claimed.
 */
export async function linkGuestAudits(guestId: string, uid: string): Promise<number> {
  const db = requireDb();

  const snapshot = await db.collection("audits").where("guestId", "==", guestId).get();
  if (snapshot.empty) return 0;

  let linked = 0;
  const batch = db.batch();
  const now = new Date();
  snapshot.forEach((doc) => {
    const d = doc.data();
    const expiresMs = d?.expiresAt?.toMillis?.() ?? null;
    if (!d?.userId && expiresMs !== null && expiresMs < Date.now()) {
      return; // expired guest report — never link
    }
    batch.update(doc.ref, {
      userId: uid,
      guestId: null,
      updatedAt: now,
      expiresAt: FieldValue.delete(),
      retention: FieldValue.delete(),
    });
    linked++;
  });
  if (linked > 0) await batch.commit();
  return linked;
}

/* ------------------------------------------------------------------ */
/*  Guest free-audit claim (atomic)                                    */
/* ------------------------------------------------------------------ */

/**
 * Safety window for PENDING claims. A serverless request that crashes or
 * times out after claiming (before finalize/release) must not block the
 * guest — or the domain — forever. Audits are capped at maxDuration=30s, so
 * anything pending longer than this is provably dead and may be recovered.
 */
export const CLAIM_SAFETY_WINDOW_MS = 3 * 60 * 1000; // 3 minutes

/**
 * Atomic one-free-audit claim on guests/{guestId}.
 *
 * State model: available → pending → consumed.
 *
 * Runs as a Firestore transaction so two simultaneous first requests can
 * NEVER both succeed:
 *   - doc exists with auditUsed=true              → { claimed:false, used:true }
 *   - doc exists with a FRESH in-flight claim     → { claimed:false, used:false }
 *     (a concurrent audit is running — do not double-run)
 *   - doc exists with a STALE claim (> safety ms,
 *     crashed/timed-out serverless invocation)    → claim is RECOVERED and
 *     re-claimed by this request                  → { claimed:true }
 *   - otherwise                                   → claim created {claimed:true}
 *
 * The claim is PENDING only: the caller MUST call finalizeGuestAudit() after
 * fetch + analysis + Firestore save + read-back ALL succeed, or
 * releaseGuestClaim() on any failure so the free attempt is restored.
 * Failures therefore never consume the guest's single audit (§2).
 */
export async function tryClaimGuestAudit(
  guestId: string
): Promise<{ claimed: true } | { claimed: false; used: boolean }> {
  const db = requireDb();
  const ref = db.collection("guests").doc(guestId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data() as {
      auditUsed?: boolean;
      pendingClaim?: boolean;
      pendingSince?: { toMillis?: () => number };
    } | undefined;

    if (snap.exists && d?.auditUsed === true) {
      return { claimed: false, used: true };
    }

    const now = new Date();
    if (snap.exists && d?.pendingClaim === true) {
      const pendingSinceMs = d?.pendingSince?.toMillis?.() ?? 0;
      const stale = now.getTime() - pendingSinceMs > CLAIM_SAFETY_WINDOW_MS;
      if (!stale) {
        // A concurrent audit genuinely in flight — do not double-run.
        return { claimed: false, used: false };
      }
      console.warn(
        `[guests] Recovering stale pending claim for ${guestId} (age ${Math.round((now.getTime() - pendingSinceMs) / 1000)}s)`
      );
      // Fall through: stale claim is overwritten below (safe recovery).
    }

    tx.set(
      ref,
      {
        pendingClaim: true,
        auditUsed: false,
        pendingSince: now,
        updatedAt: now,
      },
      { merge: true }
    );
    return { claimed: true };
  });
}

/** Finalize a pending guest claim — ONLY after verified persistence. */
export async function finalizeGuestAudit(guestId: string, auditId: string): Promise<void> {
  const db = requireDb();
  await db
    .collection("guests")
    .doc(guestId)
    .set(
      {
        auditUsed: true,
        pendingClaim: false,
        auditId,
        userId: null,
        updatedAt: new Date(),
      },
      { merge: true }
    );
}

/**
 * Restore the guest's free attempt after a failed/aborted audit. If no prior
 * usage exists the document is removed entirely so guests/{id} never lingers
 * as a phantom "used" record.
 */
export async function releaseGuestClaim(guestId: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    const ref = db.collection("guests").doc(guestId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      if (snap.data()?.auditUsed === true) return; // real usage — keep
      tx.delete(ref);
    });
  } catch (err) {
    console.error("[firestore] releaseGuestClaim failed:", err);
  }
}

/* ------------------------------------------------------------------ */
/*  Domain cooldown                                                    */
/* ------------------------------------------------------------------ */

export interface DomainCooldownInfo {
  latestAuditId: string | null;
  lastAuditAtMs: number;
  nextAllowedAtMs: number;
}

export async function getDomainCooldown(hostname: string): Promise<DomainCooldownInfo | null> {
  const db = getAdminDb();
  if (!db) return null;
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) return null;

  const snap = await db.collection("domains").doc(canonical).get();
  if (!snap.exists) return null;

  const d = snap.data();
  const lastAuditAtMs = d?.lastAuditAt?.toMillis?.() ?? 0;
  return {
    latestAuditId: d?.latestAuditId ?? null,
    lastAuditAtMs,
    nextAllowedAtMs: d?.nextAllowedAt?.toMillis?.() ?? lastAuditAtMs + DOMAIN_COOLDOWN_MS,
  };
}

export async function recordDomainAuditInFirestore(
  hostname: string,
  auditId: string,
  when: Date
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const canonical = extractCanonicalHostname(hostname);
  await db
    .collection("domains")
    .doc(canonical)
    .set(
      {
        hostname: canonical,
        latestAuditId: auditId,
        lastAuditAt: when,
        nextAllowedAt: new Date(when.getTime() + DOMAIN_COOLDOWN_MS),
        pendingClaim: false,
      },
      { merge: true }
    );
}

/**
 * ATOMIC cooldown claim — closes the check-then-write race where two
 * simultaneous requests could both pass a plain getDomainCooldown() read and
 * generate two audits for the same hostname inside the 7-day window.
 *
 * Runs as a Firestore transaction on domains/{hostname}:
 *   - if an unexpired cooldown exists → NOT claimed, existing audit returned;
 *   - otherwise the claim is written immediately (lastAuditAt = now).
 *
 * The caller MUST call releaseDomainClaim() with the returned snapshot if the
 * audit subsequently fails, restoring the previous state so a failed attempt
 * never burns the domain's cooldown slot.
 */
export async function tryClaimDomainCooldown(
  hostname: string
): Promise<
  | { claimed: true; previous: { latestAuditId: string | null; lastAuditAtMs: number } | null }
  | { claimed: false; existingAuditId: string | null }
> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) throw new Error("INVALID_HOSTNAME");

  const ref = db.collection("domains").doc(canonical);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data();
    const lastAuditAtMs = snap.exists && d?.lastAuditAt?.toMillis ? d.lastAuditAt.toMillis() : 0;

    if (
      lastAuditAtMs > 0 &&
      Date.now() - lastAuditAtMs < DOMAIN_COOLDOWN_MS &&
      snap.exists
    ) {
      // Completed audit inside the window → serve the existing report.
      if (typeof d?.latestAuditId === "string" && d.latestAuditId) {
        return { claimed: false, existingAuditId: d.latestAuditId };
      }
      // Another request holds a PENDING claim — do not let a second concurrent
      // request slip past the cooldown. BUT a crashed/timed-out invocation
      // must not block the hostname forever: claims older than the safety
      // window are provably dead and are recovered below.
      if ((d as { pendingClaim?: boolean })?.pendingClaim === true) {
        const pendingSinceMs =
          (d as { pendingSince?: { toMillis?: () => number } })?.pendingSince?.toMillis?.() ?? 0;
        const stale = Date.now() - pendingSinceMs > CLAIM_SAFETY_WINDOW_MS;
        if (!stale) {
          return { claimed: false, existingAuditId: null };
        }
        console.warn(
          `[domains] Recovering stale pending claim for ${canonical} (age ${Math.round((Date.now() - pendingSinceMs) / 1000)}s)`
        );
      }
    }

    const previous =
      snap.exists && lastAuditAtMs > 0
        ? { latestAuditId: (d?.latestAuditId as string) ?? null, lastAuditAtMs }
        : null;

    tx.set(
      ref,
      {
        hostname: canonical,
        latestAuditId: null, // filled by recordDomainAuditInFirestore on success
        lastAuditAt: new Date(),
        nextAllowedAt: new Date(Date.now() + DOMAIN_COOLDOWN_MS),
        pendingClaim: true,
        pendingSince: new Date(),
      },
      { merge: false }
    );
    return { claimed: true, previous };
  });
}

/** Restore the pre-claim domain state after a failed/aborted audit. */
export async function releaseDomainClaim(
  hostname: string,
  previous: { latestAuditId: string | null; lastAuditAtMs: number } | null
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) return;
  try {
    if (!previous) {
      await db.collection("domains").doc(canonical).delete();
      return;
    }
    await db
      .collection("domains")
      .doc(canonical)
      .set(
        {
          hostname: canonical,
          latestAuditId: previous.latestAuditId,
          lastAuditAt: new Date(previous.lastAuditAtMs),
          nextAllowedAt: new Date(previous.lastAuditAtMs + DOMAIN_COOLDOWN_MS),
          pendingClaim: false,
        },
        { merge: false }
      );
  } catch (err) {
    console.error("[firestore] releaseDomainClaim failed:", err);
  }
}

/* ------------------------------------------------------------------ */
/*  Guests                                                             */
/* ------------------------------------------------------------------ */

/*
 * Guest free-audit state lives exclusively in the ATOMIC claim functions
 * above (tryClaimGuestAudit / finalizeGuestAudit / releaseGuestClaim).
 * The old check-then-act pair (isGuestAuditUsed + markGuestAuditUsed) was
 * removed: it allowed two simultaneous first requests to both succeed.
 */

/* ────────────────────────────────────────────────────────────────
 * Per-IP audit window (globally consistent production rate limit).
 * Process-local maps cannot enforce limits across Vercel instances;
 * this transactional Firestore counter is the trusted production check.
 * Collection: auditIpLimits/{ipHash} — server-only (rules deny clients).
 * ──────────────────────────────────────────────────────────────── */

const IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * Generic DISTRIBUTED fixed-window rate limiter backed by Firestore
 * transactions (works across Vercel instances, unlike in-process Maps).
 *
 * Returns:
 *   { allowed, retryAfterSeconds } on a definitive answer, or
 *   null when the limiter INFRASTRUCTURE itself failed (callers must apply
 *   their own explicit fail-open/fail-closed policy — never silently disable).
 *
 * Keys are opaque identifiers (already hashed/salted by callers where needed);
 * no raw emails, passwords, or other sensitive data are ever stored.
 */
export async function consumeRateLimit(
  key: string,
  maxPerWindow: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const db = getAdminDb();
  if (!db) return null;

  const ref = db.collection("rateLimits").doc(key);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data() as { windowStart?: { toMillis?: () => number }; count?: number } | undefined;
      const now = Date.now();
      const windowStartMs = snap.exists && data?.windowStart?.toMillis ? data.windowStart.toMillis() : 0;

      if (!snap.exists || now - windowStartMs >= windowMs) {
        tx.set(ref, { windowStart: new Date(now), count: 1 }, { merge: true });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      const nextCount = (data?.count ?? 0) + 1;
      if (nextCount > maxPerWindow) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(10, Math.ceil((windowStartMs + windowMs - now) / 1000)),
        };
      }
      tx.set(ref, { count: nextCount }, { merge: true });
      return { allowed: true, retryAfterSeconds: 0 };
    });
    return result;
  } catch (err) {
    // Infrastructure failure — caller decides policy. Loudly logged.
    console.error("[firestore] consumeRateLimit infrastructure failure:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Stable, salted, non-reversible identifier for rate-limit keys. */
export function rateLimitKey(...parts: Array<string | number>): string {
  return createHash("sha256").update(`rankly-rl:${parts.join("|")}`).digest("hex").slice(0, 40);
}

/**
 * Refund a previously consumed fixed-window slot (best-effort). Used when an
 * audit fails AFTER its quota was consumed at claim time, so failures never
 * permanently burn a legitimate user's window. Never increments; silently
 * ignores missing/expired windows.
 */
export async function refundRateLimit(key: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    const ref = db.collection("rateLimits").doc(key);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const count = (snap.data()?.count as number | undefined) ?? 0;
      if (count <= 1) {
        tx.delete(ref);
        return;
      }
      tx.set(ref, { count: count - 1 }, { merge: true });
    });
  } catch (err) {
    console.error("[firestore] refundRateLimit failed:", err);
  }
}

export async function checkIpFirestoreLimit(
  ip: string,
  maxPerWindow = 5
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const db = getAdminDb();
  if (!db) return { allowed: true, retryAfterSeconds: 0 };

  const hash = createHash("sha256").update(`rankly-ip:${ip}`).digest("hex").slice(0, 40);
  const ref = db.collection("auditIpLimits").doc(hash);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      const data = snap.data() as { windowStart?: { toMillis?: () => number }; count?: number } | undefined;
      const windowStartMs = snap.exists && data?.windowStart?.toMillis ? data.windowStart.toMillis!() : 0;

      if (!snap.exists || now - windowStartMs >= IP_WINDOW_MS) {
        tx.set(ref, { windowStart: new Date(now), count: 1 }, { merge: true });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      const nextCount = (data?.count ?? 0) + 1;
      if (nextCount > maxPerWindow) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(60, Math.ceil((windowStartMs + IP_WINDOW_MS - now) / 1000)),
        };
      }
      tx.set(ref, { count: nextCount }, { merge: true });
      return { allowed: true, retryAfterSeconds: 0 };
    });
    return result;
  } catch (err) {
    // Rate limiting must never hard-break audits; the in-process limiter and
    // other guards remain. Log for visibility.
    console.warn("[firestore] IP window check failed (fail-open):", err instanceof Error ? err.message : err);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/* ------------------------------------------------------------------ */
/*  Users                                                              */
/* ------------------------------------------------------------------ */

export async function ensureUserProfile(
  profile: {
    uid: string;
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
    provider: string;
  },
  opts?: {
    nickname?: string;
    markLogin?: boolean;
    /** Partial onboarding draft — persisted so users can resume midway. */
    onboarding?: { websiteType?: string; goals?: string };
    onboardingStep?: number;
    onboardingCompleted?: boolean;
    /** Optional short bio — already sanitized/length-capped by the route. */
    bio?: string;
    /**
     * Optional profile links — ALREADY validated server-side (https + known
     * hosts). When provided, replaces the whole links map; an empty object
     * clears it.
     */
    links?: Record<string, string> | null;
  }
): Promise<void> {
  const db = getAdminDb();
  // NEVER silently no-op: callers must be able to distinguish a successful
  // sync from an unconfigured/failed one (routes translate this to 503).
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const ref = db.collection("users").doc(profile.uid);
  const snap = await ref.get();
  const now = new Date();
  const nickname = opts?.nickname?.trim() || null;

  const buildPatch = (): Record<string, unknown> => {
    const patch: Record<string, unknown> = {};
    if (nickname) patch.nickname = nickname;
    if (typeof opts?.bio === "string") {
      if (opts.bio.length > 0) patch.bio = opts.bio;
      else patch.bio = FieldValue.delete();
    }
    if (opts?.links !== undefined) {
      const entries = Object.entries(opts.links ?? {}).filter(([, v]) => typeof v === "string" && v.length > 0);
      if (entries.length > 0) {
        patch.links = Object.fromEntries(entries);
      } else {
        patch.links = FieldValue.delete();
      }
    }
    if (opts?.onboarding) {
      // Merge draft fields individually so partial updates never erase siblings.
      if (opts.onboarding.websiteType) patch["onboarding.websiteType"] = opts.onboarding.websiteType;
      if (opts.onboarding.goals) patch["onboarding.goals"] = opts.onboarding.goals;
      patch["onboarding.updatedAt"] = now;
    }
    if (typeof opts?.onboardingStep === "number") {
      patch.onboardingStep = Math.max(1, Math.min(5, Math.round(opts.onboardingStep)));
    }
    if (typeof opts?.onboardingCompleted === "boolean") {
      patch.onboardingCompleted = opts.onboardingCompleted;
    }
    return patch;
  };

  if (!snap.exists) {
    await ref.set({
      uid: profile.uid,
      displayName: profile.displayName,
      email: profile.email,
      photoURL: profile.photoURL,
      provider: profile.provider,
      nickname,
      plan: "free",
      onboardingCompleted: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
      ...(opts?.onboarding ? { onboarding: opts.onboarding } : {}),
      ...(typeof opts?.onboardingStep === "number" ? { onboardingStep: opts.onboardingStep } : {}),
    });
  } else {
    // Out-of-order protection: once a user's onboarding is COMPLETED, late
    // draft saves from older wizard requests can never regress the state.
    const alreadyCompleted = snap.data()?.onboardingCompleted === true;
    if (alreadyCompleted && !opts?.onboardingCompleted) {
      // Only identity/login metadata still applies.
      const patch: Record<string, unknown> = { updatedAt: now };
      if (nickname) patch.nickname = nickname;
      if (opts?.markLogin) patch.lastLoginAt = now;
      if (Object.keys(patch).length > 0) {
        await ref.set(patch, { merge: true });
      }
      return;
    }

    const patch = buildPatch();
    patch.updatedAt = now;
    if (opts?.markLogin) patch.lastLoginAt = now;
    if (Object.keys(patch).length > 0) {
      await ref.set(patch, { merge: true });
    }
  }
}

/**
 * Server-side read-back after a profile write. A sync response of 200 is only
 * truthful if the document was actually persisted AND can be read back.
 */
export async function verifyUserProfileWrite(uid: string): Promise<void> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists || snap.data()?.uid !== uid) {
    throw new Error(`USER_PROFILE_READ_BACK_FAILED: users/${uid} missing or invalid after write`);
  }
}

/**
 * Canonical completion write: onboardingCompleted=true + onboardingStep=5.
 * Called ONLY after the audit pipeline has fully succeeded (save + verified
 * read-back). The 5-step model is: 1 Identity, 2 Website type, 3 Website,
 * 4 Focus, 5 Review. The write is verified by an immediate read-back so the
 * endpoint can never claim success over a lost write.
 */
export async function markOnboardingComplete(uid: string): Promise<void> {
  const db = requireDb();
  const now = new Date();
  await db.collection("users").doc(uid).set(
    {
      onboardingCompleted: true,
      onboardingStep: 5,
      updatedAt: now,
    },
    { merge: true }
  );
  // Read-back: confirm the completion flag actually persisted.
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists || snap.data()?.onboardingCompleted !== true) {
    throw new Error(`ONBOARDING_READ_BACK_FAILED: users/${uid} did not persist onboardingCompleted`);
  }
}

/** Readable profile subset for the signed-in user's own UI. */
export async function getUserProfileSubset(uid: string): Promise<{
  nickname: string | null;
  displayName: string | null;
  photoURL: string | null;
  bio: string | null;
  links: Record<string, string> | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboarding: { websiteType: string | null; goals: string | null };
} | null> {
  // Throws (never returns a fake "no profile") when Firestore is unavailable;
  // null strictly means the users/{uid} document genuinely does not exist.
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const d = snap.data() ?? {};
  const ob = (d.onboarding ?? {}) as { websiteType?: string; goals?: string };
  return {
    nickname: d.nickname ?? null,
    displayName: d.displayName ?? null,
    photoURL: typeof d.photoURL === "string" ? d.photoURL : null,
    bio: typeof d.bio === "string" ? d.bio : null,
    links:
      d.links && typeof d.links === "object" && !Array.isArray(d.links)
        ? Object.fromEntries(
            Object.entries(d.links as Record<string, unknown>).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string"
            )
          )
        : null,
    onboardingCompleted: Boolean(d.onboardingCompleted),
    onboardingStep: typeof d.onboardingStep === "number" ? d.onboardingStep : 1,
    onboarding: { websiteType: ob.websiteType ?? null, goals: ob.goals ?? null },
  };
}

/**
 * Server-managed profile photo state (Phase 3 Step 2 §3/§4).
 * The photo URL is written ONLY by /api/me/photo after the upload has been
 * validated and stored under the authenticated user's own prefix — clients
 * can never point photoURL at arbitrary destinations.
 */
export async function setUserPhoto(
  uid: string,
  photo: { url: string; path: string } | null
): Promise<void> {
  const db = requireDb();
  await db.collection("users").doc(uid).set(
    {
      ...(photo ? { photoURL: photo.url, photoPath: photo.path } : { photoURL: FieldValue.delete(), photoPath: FieldValue.delete() }),
      updatedAt: new Date(),
    },
    { merge: true }
  );
}

/** Returns the stored blob path for the user's current photo, if any. */
export async function getUserPhotoPath(uid: string): Promise<string | null> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  const path = snap.data()?.photoPath;
  return typeof path === "string" ? path : null;
}
