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
import { extractCanonicalHostname } from "@/lib/url";
import { ExploreAuditRecord, SeoAuditReport } from "@/types/audit";
import { DEMO_AUDIT } from "@/lib/demo-data";

export const DOMAIN_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const AUDIT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PUBLIC_AUDITS = 500;

export type AuditVisibility = "public" | "private";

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

export async function getAuditFromFirestore(
  idOrDomain: string
): Promise<{ report: SeoAuditReport; userId: string | null; visibility: AuditVisibility } | null> {
  const db = getAdminDb();
  if (!db) return null;

  if (idOrDomain.toLowerCase() === "demo") {
    return { report: DEMO_AUDIT, userId: null, visibility: "public" };
  }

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

  return {
    report: data.reportData,
    userId: data.userId ?? null,
    visibility: data.visibility === "private" ? "private" : "public",
  };
}

/** Recent public audits for the Rankly Index. */
export async function getPublicRecentAudits(limit = 50): Promise<ExploreAuditRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  try {
    // Fetch newest-first then filter in-process — avoids a composite index.
    const snapshot = await db
      .collection("audits")
      .orderBy("createdAt", "desc")
      .limit(MAX_PUBLIC_AUDITS)
      .get();

    const cutoff = Date.now() - AUDIT_TTL_MS;
    const records: ExploreAuditRecord[] = [];

    snapshot.forEach((doc) => {
      const data = doc.data();
      if (data.visibility !== "public") return;
      const createdAtMs = data.createdAt?.toMillis?.() ?? 0;
      if (createdAtMs < cutoff) return;
      // Skip expired guest reports
      const expiresMs = data.expiresAt?.toMillis?.() ?? null;
      if (!data.userId && expiresMs && expiresMs < Date.now()) return;
      records.push({
        id: data.auditId ?? doc.id,
        domain: data.hostname ?? "",
        overallScore: data.scores?.overall ?? 0,
        scoreInterpretation:
          data.reportData?.scoreInterpretation ??
          (data.scores?.overall >= 80
            ? "Strong"
            : data.scores?.overall >= 60
              ? "Moderate"
              : "Needs work"),
        pillars: {
          seo: data.scores?.seo ?? 0,
          aeo: data.scores?.aeo ?? 0,
          geo: data.scores?.geo ?? 0,
        },
        categories: {
          technical: data.reportData?.categories?.technical?.score ?? 0,
          onpage: data.reportData?.categories?.onpage?.score ?? 0,
          content: data.reportData?.categories?.content?.score ?? 0,
          social: data.reportData?.categories?.social?.score ?? 0,
        },
        timestamp: createdAtMs,
        timeAgo: "just now",
      });
    });

    return records.slice(0, limit);
  } catch (err) {
    // A Firestore failure must surface — callers translate it into a 503.
    // Never mask an outage as an empty (but "successful") index.
    console.error("[firebase/audits] getPublicRecentAudits failed:", err);
    throw err;
  }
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
  const db = getAdminDb();
  if (!db) return [];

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

/** Link guest-created audits to a newly authenticated user (cookie-verified). */
export async function linkGuestAudits(guestId: string, uid: string): Promise<number> {
  const db = getAdminDb();
  if (!db) return 0;

  const snapshot = await db.collection("audits").where("guestId", "==", guestId).get();
  if (snapshot.empty) return 0;

  let linked = 0;
  const batch = db.batch();
  snapshot.forEach((doc) => {
    batch.update(doc.ref, { userId: uid, guestId: null, updatedAt: new Date() });
    linked++;
  });
  await batch.commit();
  return linked;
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
      // Another request holds a PENDING claim (audit currently running) —
      // do not let a second concurrent request slip past the cooldown.
      if ((d as { pendingClaim?: boolean })?.pendingClaim === true) {
        return { claimed: false, existingAuditId: null };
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

export async function isGuestAuditUsed(guestId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const snap = await db.collection("guests").doc(guestId).get();
  return Boolean(snap.exists && snap.data()?.auditUsed);
}

export async function markGuestAuditUsed(
  guestId: string,
  auditId: string,
  uidIfLinked: string | null
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  await db
    .collection("guests")
    .doc(guestId)
    .set(
      {
        auditUsed: true,
        auditId,
        userId: uidIfLinked,
        updatedAt: new Date(),
      },
      { merge: true }
    );
}

/* ────────────────────────────────────────────────────────────────
 * Per-IP audit window (globally consistent production rate limit).
 * Process-local maps cannot enforce limits across Vercel instances;
 * this transactional Firestore counter is the trusted production check.
 * Collection: auditIpLimits/{ipHash} — server-only (rules deny clients).
 * ──────────────────────────────────────────────────────────────── */

const IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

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
 * Canonical completion write: onboardingCompleted=true + onboardingStep=5.
 * Called ONLY after the audit pipeline has fully succeeded (save + verified
 * read-back). The 5-step model is: 1 Identity, 2 Website type, 3 Website,
 * 4 Focus, 5 Review.
 */
export async function markOnboardingComplete(uid: string): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const now = new Date();
  await db.collection("users").doc(uid).set(
    {
      onboardingCompleted: true,
      onboardingStep: 5,
      updatedAt: now,
    },
    { merge: true }
  );
}

/** Readable profile subset for the signed-in user's own UI. */
export async function getUserProfileSubset(uid: string): Promise<{
  nickname: string | null;
  displayName: string | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboarding: { websiteType: string | null; goals: string | null };
} | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const d = snap.data() ?? {};
  const ob = (d.onboarding ?? {}) as { websiteType?: string; goals?: string };
  return {
    nickname: d.nickname ?? null,
    displayName: d.displayName ?? null,
    onboardingCompleted: Boolean(d.onboardingCompleted),
    onboardingStep: typeof d.onboardingStep === "number" ? d.onboardingStep : 1,
    onboarding: { websiteType: ob.websiteType ?? null, goals: ob.goals ?? null },
  };
}
