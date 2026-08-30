import { describe, it, expect } from "vitest";
import { formatRetryAfter, buildRateLimitMessage } from "@/lib/client/rate-limit-messages";

describe("formatRetryAfter — server-provided remaining time only", () => {
  it("formats sub-minute values in seconds", () => {
    expect(formatRetryAfter(59)).toBe("59s");
    expect(formatRetryAfter(1)).toBe("1s");
  });

  it("formats whole minutes without a seconds suffix", () => {
    expect(formatRetryAfter(120)).toBe("2m");
    expect(formatRetryAfter(60)).toBe("1m");
  });

  it("formats minutes + seconds compactly", () => {
    expect(formatRetryAfter(84)).toBe("1m 24s");
    expect(formatRetryAfter(110)).toBe("1m 50s");
    expect(formatRetryAfter(3600)).toBe("60m");
  });

  it("clamps invalid/negative values to 0s without inventing timing", () => {
    expect(formatRetryAfter(-5)).toBe("0s");
    expect(formatRetryAfter(Number.NaN)).toBe("0s");
    expect(formatRetryAfter(0)).toBe("0s");
  });
});

describe("buildRateLimitMessage — never claims 5/hour for the wrong window", () => {
  it("uid-hourly: hourly UID copy", () => {
    const msg = buildRateLimitMessage("uid-hourly", 3540);
    expect(msg).toContain("hourly audit limit");
    expect(msg).toContain("59m");
  });

  it("ip-hourly: network copy", () => {
    const msg = buildRateLimitMessage("ip-hourly");
    expect(msg).toContain("Too many audit requests from this network");
    expect(msg).not.toMatch(/5 audits per hour/);
  });

  it("audit-pacing: 2-minute pacing language + real remaining time", () => {
    const msg = buildRateLimitMessage("audit-pacing", 110);
    expect(msg).toContain("2 minutes");
    expect(msg).toContain("Try again in 1m 50s.");
    expect(msg).not.toMatch(/5 audits per hour/);
  });

  it("guest-daily: guest copy", () => {
    expect(buildRateLimitMessage("guest-daily")).toContain("free-audit limit for today");
  });

  it("unknown/missing limitType uses generic copy and never names 5/hour", () => {
    const generic = buildRateLimitMessage(undefined, 90);
    expect(generic).toContain("current audit limit");
    expect(generic).not.toMatch(/5 audits per hour/);
    expect(buildRateLimitMessage("mystery-type")).toBe(buildRateLimitMessage(undefined, 0));
  });

  it("omits the retry suffix when the server sends no retryAfter", () => {
    const msg = buildRateLimitMessage("audit-pacing");
    expect(msg).not.toContain("Try again in");
  });
});