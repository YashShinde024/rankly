// @vitest-environment node
import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { proxy, config as proxyConfig } from "../src/proxy";
import {
  buildContentSecurityPolicy,
  buildStaticContentSecurityPolicy,
  CSP_NONCE_HEADER,
  CSP_PATHNAME_HEADER,
  FIREBASE_AUTH_CONNECT_ORIGINS,
  FIREBASE_AUTH_FRAME_ORIGINS,
} from "../src/lib/csp/policy";

const NONCE = "unit-test-nonce-abcdef123456==";

describe("buildContentSecurityPolicy", () => {
  const prod = buildContentSecurityPolicy(NONCE, false);
  const dev = buildContentSecurityPolicy(NONCE, true);

  it("carries the per-request nonce (required by Next.js inline runtime + custom JSON-LD scripts)", () => {
    expect(prod).toContain(`'nonce-${NONCE}'`);
  });

  it("uses strict-dynamic so trusted scripts propagate execution", () => {
    expect(prod).toContain("'strict-dynamic'");
  });

  it("does not allowlist any ad origins in script-src — no wildcards or broad sources", () => {
    const scriptSrc = prod.split("; ").find((d) => d.startsWith("script-src"))!;
    // No wildcard protocol/host anywhere in the policy.
    expect(prod).not.toMatch(/https?:\*/);
    expect(prod).not.toContain("*");
    // No third-party ad script hosts in script-src
    const hostSources = scriptSrc
      .split(" ")
      .filter((s) => s.startsWith("https://") || s.startsWith("http://"));
    expect(hostSources).toEqual([]);
    expect(prod).not.toContain("n6wxm.com");
    expect(prod).not.toContain("nap5k.com");
  });

  it("never allows unsafe-inline for scripts", () => {
    const scriptSrc = prod.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it("adds unsafe-eval ONLY in development (React dev overlays need it)", () => {
    const devScriptSrc = dev.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(devScriptSrc).toContain("'unsafe-eval'");
    const prodScriptSrc = prod.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(prodScriptSrc).not.toContain("'unsafe-eval'");
  });

  it("preserves frame-ancestors 'none' (clickjacking protection)", () => {
    expect(prod).toContain("frame-ancestors 'none'");
  });

  it("keeps hardening directives: object-src, base-uri, upgrade-insecure-requests", () => {
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("base-uri 'self'");
    expect(prod).toContain("upgrade-insecure-requests");
  });

  it("keeps inline styles allowed (React style attributes) without weakening scripts", () => {
    expect(prod).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("uses a self-only default and explicitly lists the enabled Firebase and Adsterra resources", () => {
    expect(prod).toContain("default-src 'self'");
    expect(prod).toContain(
      `connect-src 'self' ${FIREBASE_AUTH_CONNECT_ORIGINS.join(" ")} https://bicea.org https://static.nresystems.com https://cdn.storageimagedisplay.com https://mamshirt.com`
    );
    expect(prod).toContain(
      "img-src 'self' blob: data: https://bicea.org https://static.nresystems.com https://cdn.storageimagedisplay.com https://mamshirt.com"
    );
    expect(prod).toContain(
      `frame-src 'self' ${FIREBASE_AUTH_FRAME_ORIGINS.join(" ")} https://bicea.org https://static.nresystems.com https://cdn.storageimagedisplay.com https://mamshirt.com`
    );
    expect(prod).not.toMatch(/(?:connect-src|img-src|frame-src)[^;]*\*/);

    // No Google image origins remain allowlisted (provider avatars and the
    // Google favicon endpoint were removed from the product).
    expect(prod).not.toContain("googleusercontent.com");
    expect(prod).not.toContain("www.google.com");

    // Monetag and unwanted networks completely absent from policy
    expect(prod).not.toContain("n6wxm.com");
    expect(prod).not.toContain("rtmark.net");
    expect(prod).not.toContain("ldrws.com");
    expect(prod).not.toContain("aichouphaugn.com");
    expect(prod).not.toContain("nap5k.com");
    expect(prod).not.toContain("jhnwr.com");
    expect(prod).not.toContain("fleraprt.com");
  });

  it("does NOT allowlist Cloudflare Insights (edge-injected by the zone, blocked by design under strict-dynamic)", () => {
    expect(prod).not.toContain("cloudflareinsights");
  });

  it("routes violations to the sanitized reporting endpoint", () => {
    expect(prod).toContain("report-uri /api/csp-report");
  });

  it("exposes the nonce via the documented request header name", () => {
    expect(CSP_NONCE_HEADER).toBe("x-nonce");
  });

  it("uses a Proxy-owned pathname header to scope the head script", () => {
    expect(CSP_PATHNAME_HEADER).toBe("x-rankly-pathname");
  });

  it("produces a single-line header value (no raw newlines)", () => {
    expect(prod).not.toContain("\n");
    expect(prod.trim()).toBe(prod);
  });
});

describe("CSP proxy", () => {
  it("issues the same nonce policy to Next's render request and the browser response", () => {
    const response = proxy(new NextRequest("https://rankly.nyxen.in/"));
    const responsePolicy = response.headers.get("Content-Security-Policy");
    const requestPolicy = response.headers.get("x-middleware-request-content-security-policy");
    const requestPath = response.headers.get("x-middleware-request-x-rankly-pathname");

    expect(responsePolicy).toContain("default-src 'self'");
    expect(responsePolicy).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    // Next serializes headers forwarded upstream from Proxy under this
    // middleware-prefixed name. It is how App Router discovers the nonce and
    // stamps its inline hydration/runtime scripts.
    expect(requestPolicy).toContain("'nonce-");
    expect(requestPolicy).toBe(responsePolicy);
    expect(requestPath).toBe("/");
  });

  it("applies the nonce policy to document routes and excludes API/assets", () => {
    const source = proxyConfig.matcher[0].source;
    expect(source).toBe("/((?!api|_next/static|_next/image|favicon.ico).*)");
  });
});

describe("buildStaticContentSecurityPolicy", () => {
  const sampleHash = "sha256-ShBYXm0bozHwtpEyO5aFk2IZZCVLp+tJWaRlJgBgQhc=";
  const policy = buildStaticContentSecurityPolicy([sampleHash, "invalid-token", sampleHash]);

  it("allows same-origin chunks and exact hashes without strict-dynamic or unsafe script sources", () => {
    const scriptSrc = policy.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(scriptSrc).toContain(`'${sampleHash}'`);
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).not.toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain("invalid-token");
  });

  it("deduplicates repeated hashes", () => {
    const matches = policy.match(new RegExp(sampleHash.replace(/[+/=]/g, "\\$&"), "g")) ?? [];
    expect(matches.length).toBe(1);
  });
});
