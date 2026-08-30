import { NextRequest } from "next/server";
import { persistenceEngine } from "@/lib/store/persistence";
import { extractCanonicalHostname } from "@/lib/url";

interface RateLimitRecord {
  timestamps: number[];
}

export interface DomainCooldownRecord {
  auditId: string;
  timestamp: number;
}

/**
 * Pure, testable client-IP picker (see AntiAbuseManager.extractClientIp for
 * the trust-order rationale). Strips ports and normalizes whitespace.
 */
export function pickTrustedClientIp(headers: Headers, deployed = Boolean(process.env.VERCEL_ENV)): string {
  const clean = (raw: string | null): string | null => {
    if (!raw) return null;
    let value = raw.trim();
    if (!value) return null;
    // [::1]:8080 → ::1
    if (value.startsWith("[")) {
      const close = value.indexOf("]");
      if (close > 0) value = value.slice(1, close);
      return value || null;
    }
    // 1.2.3.4:5678 → 1.2.3.4 (only when the value contains exactly one colon;
    // raw IPv6 addresses have several and must be left untouched).
    const colons = (value.match(/:/g) ?? []).length;
    if (colons === 1 && value.includes(".")) {
      value = value.split(":")[0];
    }
    return value || null;
  };

  if (deployed) {
    // Vercel documents this as its platform-generated client address. Do not
    // trust CF-Connecting-IP, X-Real-IP, or ordinary XFF: direct Vercel
    // aliases make those client-provided headers forgeable.
    return clean(headers.get("x-vercel-forwarded-for")) ?? "unknown";
  }

  // Development has no trusted edge. This fallback exists only for local
  // tooling and tests and is never used by a Vercel deployment.
  return clean(headers.get("x-forwarded-for")?.split(",")[0] ?? null) ?? clean(headers.get("x-real-ip")) ?? "127.0.0.1";
}

class AntiAbuseManager {
  private ipStore = new Map<string, RateLimitRecord>();
  private domainStore = new Map<string, DomainCooldownRecord>();
  private activeConcurrency = 0;
  private readonly maxConcurrency = 10;
  // This is a local defence-in-depth mirror. It may never be stricter than
  // the authoritative authenticated IP window in /api/audit (10/hour), or
  // it would silently change a documented IP rejection into a 5/hour one.
  // Guest-specific 2/hour enforcement remains in the Firestore reservation.
  private readonly maxRequestsPerIp = 10;
  private readonly ipWindowMs = 60 * 60 * 1000; // 1 hour
  private readonly domainCooldownMs = 7 * 24 * 60 * 60 * 1000; // 7 days

  constructor() {
    if (typeof setInterval !== "undefined") {
      setInterval(() => this.cleanup(), 60 * 60 * 1000);
    }
  }

  /**
   * Safely extract the client IP from proxy headers.
   *
   * TRUST ORDER (Phase 2 §11 — do not make the limiter trivially bypassable
   * with a custom header):
   *   1. x-real-ip        — set/OVERWRITTEN by the Vercel edge; clients cannot
   *                         forge it on Vercel deployments.
   *   2. x-forwarded-for  — on Vercel the platform replaces this value at the
   *                         edge with the real client address. (If Rankly is
   *                         ever deployed behind a proxy that does NOT
   *                         sanitize XFF, this order must be revisited.)
   *   3. cf-connecting-ip — Cloudflare-specific, when present.
   *   4. "127.0.0.1"      — local development only.
   *
   * The FIRST entry of XFF is used because Vercel writes exactly one value;
   * ports are stripped from IPv4:port and bracketed IPv6 forms defensively.
   */
  public extractClientIp(req: NextRequest): string {
    return pickTrustedClientIp(req.headers);
  }

  /**
   * NON-CONSUMING IP limit preview. Used for fast-fail UX before any claims
   * are made — a rejected request must never burn quota, so consumption is
   * deferred until the audit is actually allowed to start (see consumeIpLimit).
   */
  public peekIpLimit(ip: string): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const now = Date.now();
    const windowStart = now - this.ipWindowMs;
    const record = this.ipStore.get(ip);
    const used = record
      ? record.timestamps.filter((ts) => ts > windowStart).length
      : 0;
    if (used >= this.maxRequestsPerIp) {
      const oldest = record!.timestamps.filter((ts) => ts > windowStart)[0] || now;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.ipWindowMs - now) / 1000)),
      };
    }
    return { allowed: true, remaining: this.maxRequestsPerIp - used, retryAfterSeconds: 0 };
  }

  /**
   * CONSUMING IP limit check — call ONLY once the request is definitely
   * starting a new audit (after all claims succeeded). Pairs with
   * refundIpLimit so failed audits never permanently burn local-dev slots.
   */
  public consumeIpLimit(ip: string): { allowed: boolean; retryAfterSeconds: number } {
    const preview = this.peekIpLimit(ip);
    if (!preview.allowed) return { allowed: false, retryAfterSeconds: preview.retryAfterSeconds };
    let record = this.ipStore.get(ip);
    if (!record) {
      record = { timestamps: [] };
      this.ipStore.set(ip, record);
    }
    record.timestamps = record.timestamps.filter((ts) => ts > Date.now() - this.ipWindowMs);
    record.timestamps.push(Date.now());
    return { allowed: true, retryAfterSeconds: 0 };
  }

  /** Restore one consumed slot after a failed/aborted audit (best-effort). */
  public refundIpLimit(ip: string): void {
    const record = this.ipStore.get(ip);
    if (!record || record.timestamps.length === 0) return;
    record.timestamps.pop();
  }

  /** @deprecated legacy consuming pre-check — kept for compatibility; prefer peek/consume pair. */
  public checkIpLimit(ip: string): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const now = Date.now();
    const windowStart = now - this.ipWindowMs;

    let record = this.ipStore.get(ip);
    if (!record) {
      record = { timestamps: [] };
      this.ipStore.set(ip, record);
    }

    record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

    if (record.timestamps.length >= this.maxRequestsPerIp) {
      const oldest = record.timestamps[0] || now;
      const resetTime = oldest + this.ipWindowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetTime - now) / 1000));

      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    record.timestamps.push(now);
    return {
      allowed: true,
      remaining: this.maxRequestsPerIp - record.timestamps.length,
      retryAfterSeconds: 0,
    };
  }

  /**
   * Domain Cooldown: A normalized hostname can only receive one new public audit every 7 DAYS.
   * Returns recent auditId, next allowed date, and remaining seconds if existing audit is found within cooldown window.
   */
  public async checkDomainCooldown(domain: string): Promise<{
    allowed: boolean;
    cooldownActive: boolean;
    existingAuditId?: string;
    cooldownRemainingSeconds: number;
    nextAllowedDate?: string;
  }> {
    const now = Date.now();
    const canonical = extractCanonicalHostname(domain);

    // Check memory first, then persistent storage
    let existing = this.domainStore.get(canonical);
    if (!existing) {
      const persisted = await persistenceEngine.getDomainCooldown(canonical);
      if (persisted) {
        existing = persisted;
        this.domainStore.set(canonical, existing);
      }
    }

    if (existing) {
      const elapsed = now - existing.timestamp;
      if (elapsed < this.domainCooldownMs) {
        const remainingSec = Math.ceil((this.domainCooldownMs - elapsed) / 1000);
        const nextAllowedTimestamp = existing.timestamp + this.domainCooldownMs;
        const nextAllowedDate = new Date(nextAllowedTimestamp).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        });

        return {
          allowed: false,
          cooldownActive: true,
          existingAuditId: existing.auditId,
          cooldownRemainingSeconds: remainingSec,
          nextAllowedDate,
        };
      }
    }

    return {
      allowed: true,
      cooldownActive: false,
      cooldownRemainingSeconds: 0,
    };
  }

  public async recordDomainAudit(domain: string, auditId: string, timestamp = Date.now()): Promise<void> {
    const canonical = extractCanonicalHostname(domain);
    this.domainStore.set(canonical, {
      auditId,
      timestamp,
    });
    await persistenceEngine.saveDomainCooldown(canonical, auditId, timestamp);
  }

  /**
   * Server Concurrency Protection
   */
  public acquireConcurrency(): boolean {
    if (this.activeConcurrency >= this.maxConcurrency) {
      return false;
    }
    this.activeConcurrency++;
    return true;
  }

  public releaseConcurrency(): void {
    this.activeConcurrency = Math.max(0, this.activeConcurrency - 1);
  }

  private cleanup(): void {
    const now = Date.now();
    const ipWindowStart = now - this.ipWindowMs;
    for (const [key, record] of this.ipStore.entries()) {
      record.timestamps = record.timestamps.filter((ts) => ts > ipWindowStart);
      if (record.timestamps.length === 0) {
        this.ipStore.delete(key);
      }
    }

    const domainWindowStart = now - this.domainCooldownMs;
    for (const [domain, record] of this.domainStore.entries()) {
      if (record.timestamp < domainWindowStart) {
        this.domainStore.delete(domain);
      }
    }
  }

  public reset(identifier?: string): void {
    if (identifier) {
      this.ipStore.delete(identifier);
      this.domainStore.delete(extractCanonicalHostname(identifier));
    } else {
      this.ipStore.clear();
      this.domainStore.clear();
      this.activeConcurrency = 0;
    }
  }
}

export const antiAbuse = new AntiAbuseManager();
export const rateLimiter = {
  extractClientIp: (req: NextRequest) => antiAbuse.extractClientIp(req),
  check: (ip: string) => {
    const res = antiAbuse.checkIpLimit(ip);
    return {
      allowed: res.allowed,
      remaining: res.remaining,
      resetTime: Date.now() + res.retryAfterSeconds * 1000,
      retryAfterSeconds: res.retryAfterSeconds,
    };
  },
  reset: (ip: string) => antiAbuse.reset(ip),
};
