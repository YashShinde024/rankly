import { describe, it, expect, beforeEach, vi } from "vitest";
import { makeFakeFirestore } from "./helpers/fake-firestore";

/**
 * RATE-LIMIT CORRECTNESS — no partial quota consumption.
 *
 *   R1  UID allowed + IP blocked        → UID window refunded
 *   R2  IP hourly allowed + guest daily blocked → hourly refunded
 *   R3  all windows free                → every window consumed exactly once
 *   R4  limiter infrastructure failure mid-reservation → rollback of earlier
 *       windows (never a silent partial burn)
 *   R5  refundRateLimit restores consumed counters
 */

let fakeDb = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => fakeDb,
}));

import {
  consumeRateLimit,
  peekRateLimit,
  reserveRateLimits,
  refundRateLimit,
} from "@/lib/firebase/firestore-repo";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function storedCount(key: string): number | undefined {
  return (fakeDb._store.get(`rateLimits/${key}`)?.data as { count?: number } | undefined)?.count;
}

beforeEach(() => {
  fakeDb = makeFakeFirestore();
});

describe("reserveRateLimits — atomic-or-rolled-back reservation", () => {
  it("R3: consumes every window exactly once when all allow", async () => {
    const windows = [
      { key: "uid-window", max: 12, windowMs: HOUR_MS },
      { key: "ip-window", max: 20, windowMs: HOUR_MS },
    ];
    const res = await reserveRateLimits(windows);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.reserved).toHaveLength(2);
    expect(storedCount("uid-window")).toBe(1);
    expect(storedCount("ip-window")).toBe(1);
  });

  it("R1: UID allowed then IP blocked → UID quota refunded (no partial burn)", async () => {
    // Pre-exhaust the IP window so the second reservation rejects.
    for (let i = 0; i < 20; i++) await consumeRateLimit("ip-window", 20, HOUR_MS);
    expect(storedCount("ip-window")).toBe(20);

    const res = await reserveRateLimits([
      { key: "uid-window", max: 12, windowMs: HOUR_MS, limitType: "uid-hourly" },
      { key: "ip-window", max: 20, windowMs: HOUR_MS, limitType: "ip-hourly" },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok && res.kind === "limited") {
      expect(res.retryAfterSeconds).toBeGreaterThan(0);
      // The structured reason must identify WHICH window rejected, never the
      // internal key/document.
      expect(res.limitType).toBe("ip-hourly");
    }
    // The UID slot that WAS consumed must have been rolled back.
    expect(storedCount("uid-window")).toBeUndefined();
  });

  it("R6: a rejected pacing window is identified as audit-pacing", async () => {
    for (let i = 0; i < 1; i++) await consumeRateLimit("pacing", 1, 2 * 60 * 1000);

    const res = await reserveRateLimits([
      { key: "uid-hourly", max: 5, windowMs: HOUR_MS, limitType: "uid-hourly" },
      { key: "pacing", max: 1, windowMs: 2 * 60 * 1000, limitType: "audit-pacing" },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok && res.kind === "limited") {
      expect(res.limitType).toBe("audit-pacing");
      expect(res.retryAfterSeconds).toBeGreaterThan(0);
    }
    // The earlier hourly window was reserved then fully refunded.
    expect(storedCount("uid-hourly")).toBeUndefined();
  });

  it("R2: IP hourly allowed then guest daily blocked → hourly refunded", async () => {
    for (let i = 0; i < 3; i++) await consumeRateLimit("guest-daily", 3, DAY_MS);

    const res = await reserveRateLimits([
      { key: "ip-hourly", max: 5, windowMs: HOUR_MS },
      { key: "guest-daily", max: 3, windowMs: DAY_MS },
    ]);
    expect(res.ok).toBe(false);
    expect(storedCount("ip-hourly")).toBeUndefined(); // refunded
    expect(storedCount("guest-daily")).toBe(3); // untouched
  });

  it("R4: infrastructure failure mid-reservation rolls back earlier windows", async () => {
    // Poison ONLY the second window's document writes to simulate an outage
    // between the first and second reservation.
    const origCollection = fakeDb.collection.bind(fakeDb);
    (fakeDb as unknown as { collection: (n: string) => ReturnType<typeof origCollection> }).collection =
      (name: string) => {
        const c = origCollection(name);
        if (name === "rateLimits") {
          const origDoc = c.doc.bind(c);
          c.doc = (id: string) => {
            const ref = origDoc(id);
            if (id === "w2") {
              return {
                ...ref,
                set: async () => {
                  throw new Error("simulated firestore outage");
                },
              };
            }
            return ref;
          };
        }
        return c;
      };

    const res = await reserveRateLimits([
      { key: "w1", max: 5, windowMs: HOUR_MS },
      { key: "w2", max: 5, windowMs: HOUR_MS },
    ]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("infra");
    // w1 WAS consumed, then rolled back by the reservation.
    expect(storedCount("w1")).toBeUndefined();
  });

  it("R5: refundRateLimit decrements and deletes empty windows", async () => {
    await consumeRateLimit("k", 5, HOUR_MS);
    await consumeRateLimit("k", 5, HOUR_MS);
    expect(storedCount("k")).toBe(2);
    await refundRateLimit("k");
    expect(storedCount("k")).toBe(1);
    await refundRateLimit("k");
    expect(storedCount("k")).toBeUndefined(); // fully restored
    // Refunding an empty window is a no-op.
    await refundRateLimit("k");
  });
});

describe("peekRateLimit — read-only preview", () => {
  it("does NOT consume quota while reporting rejection", async () => {
    for (let i = 0; i < 5; i++) await consumeRateLimit("peeked", 5, HOUR_MS);
    const peek = await peekRateLimit("peeked", 5, HOUR_MS);
    expect(peek?.allowed).toBe(false);
    expect(storedCount("peeked")).toBe(5); // unchanged by the peek
    const fresh = await peekRateLimit("fresh-key", 5, HOUR_MS);
    expect(fresh?.allowed).toBe(true);
    // The peek must not CREATE/CONSUME anything for the fresh key.
    expect(fakeDb._store.get("rateLimits/fresh-key")?.exists).toBe(false);
  });
});
