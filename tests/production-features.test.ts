// @vitest-environment node
import { describe, it, expect } from "vitest";
import { rateLimiter, pickTrustedClientIp } from "../src/lib/security/rate-limiter";
import { sanitizeFilename } from "../src/app/api/audit/[id]/pdf/route";
import { auditStore } from "../src/lib/store/audit-store";
import { generateAuditPdfHtml } from "../src/lib/pdf/generate-pdf";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import nextConfig from "../next.config";

describe("Production Audit Engine & PDF Tests", () => {
  it("does not make the local IP mirror stricter than the 10/hour API policy", () => {
    const testIp = "203.0.113.195";
    rateLimiter.reset(testIp);

    for (let i = 0; i < 10; i++) {
      const res = rateLimiter.check(testIp);
      expect(res.allowed).toBe(true);
    }

    const blocked = rateLimiter.check(testIp);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("prefers the platform-controlled client IP over spoofable headers", () => {
    const headers = new Headers({
      "x-forwarded-for": "6.6.6.6", // attacker-supplied
      "x-real-ip": "1.2.3.4", // Vercel-controlled — wins
    });
    headers.set("x-vercel-forwarded-for", "7.7.7.7");
    headers.set("cf-connecting-ip", "2.2.2.2");
    expect(pickTrustedClientIp(headers, true)).toBe("7.7.7.7");

    const xffOnly = new Headers({ "x-forwarded-for": "5.5.5.5:1234, 10.0.0.1" });
    expect(pickTrustedClientIp(xffOnly, true)).toBe("unknown");
    expect(pickTrustedClientIp(xffOnly, false)).toBe("5.5.5.5"); // port stripped locally

    const none = new Headers();
    expect(pickTrustedClientIp(none, true)).toBe("unknown");
    expect(pickTrustedClientIp(none, false)).toBe("127.0.0.1");
  });

  it("sanitizes filenames safely for PDF downloads", () => {
    expect(sanitizeFilename("https://example.com/path?token=123")).toBe("https-example-com-path-token-123");
    expect(sanitizeFilename("linear.app")).toBe("linear-app");
    expect(sanitizeFilename("github.com/org/repo")).toBe("github-com-org-repo");
  });

  it("generates valid structured PDF HTML document", () => {
    const pdfHtml = generateAuditPdfHtml(DEMO_AUDIT);
    expect(pdfHtml).toContain("rankly");
    expect(pdfHtml).toContain("example.com");
    expect(pdfHtml).toContain("Search (SEO)");
    expect(pdfHtml).toContain("Page Health Snapshot");
    expect(pdfHtml).toContain("Your Next 3 Moves");
  });

  it("persists audits to the legacy store WITHOUT any public listing", async () => {
    // Explore was removed deliberately: the legacy engine must persist reports
    // but expose NO public index API.
    await auditStore.set(DEMO_AUDIT);
    const stored = await auditStore.get(DEMO_AUDIT.id);
    expect(stored?.overallScore).toBe(DEMO_AUDIT.overallScore);
    expect((auditStore as unknown as { getRecent?: unknown }).getRecent).toBeUndefined();
  });

  it("applies defense-in-depth response headers without changing popup COOP", async () => {
    const configured = await nextConfig.headers?.();
    const headers = configured?.[0]?.headers ?? [];
    const get = (key: string) => headers.find((h) => h.key === key)?.value;

    expect(get("Cross-Origin-Opener-Policy")).toBe("same-origin-allow-popups");
    expect(get("Strict-Transport-Security")).toContain("includeSubDomains");
    expect(get("X-Content-Type-Options")).toBe("nosniff");
    expect(get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(get("Permissions-Policy")).toContain("camera=()");
    expect(get("X-Frame-Options")).toBe("DENY");
    // CSP is issued PER-REQUEST by src/proxy.ts (nonce + strict-dynamic) — a
    // static header here could not carry a nonce and would break hydration.
    expect(get("Content-Security-Policy")).toBeUndefined();
  });
});
