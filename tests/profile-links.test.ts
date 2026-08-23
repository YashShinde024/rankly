import { describe, it, expect } from "vitest";
import { sanitizeProfileLinks, PROFILE_LINK_KEYS } from "@/lib/api/validate";

/**
 * Profile links validation (Phase 3 Step 2 §6 / TEST 5).
 * Server-side gate: https-only, known hosts for named platforms,
 * private/internal destinations rejected.
 */

describe("sanitizeProfileLinks", () => {
  it("returns null for absent input (no links provided)", () => {
    expect(sanitizeProfileLinks(undefined)).toBeNull();
    expect(sanitizeProfileLinks(null)).toBeNull();
  });

  it("returns null for non-object input", () => {
    expect(sanitizeProfileLinks("https://linkedin.com/in/x")).toBeNull();
    expect(sanitizeProfileLinks(["linkedin.com"])).toBeNull();
  });

  it("accepts valid https platform URLs on matching slots", () => {
    const out = sanitizeProfileLinks({
      linkedin: "https://www.linkedin.com/in/someone",
      x: "https://x.com/handle",
      github: "https://github.com/org/rankly",
      youtube: "https://youtube.com/@channel",
      instagram: "https://instagram.com/profile",
    });
    expect(out).toEqual({
      linkedin: "https://www.linkedin.com/in/someone",
      x: "https://x.com/handle",
      github: "https://github.com/org/rankly",
      youtube: "https://youtube.com/@channel",
      instagram: "https://instagram.com/profile",
    });
  });

  it("accepts legacy twitter.com for the x slot", () => {
    expect(sanitizeProfileLinks({ x: "https://twitter.com/handle" })).toEqual({
      x: "https://twitter.com/handle",
    });
  });

  it("rejects http:// — https only", () => {
    const out = sanitizeProfileLinks({ linkedin: "http://linkedin.com/in/x" });
    expect(out).toEqual({});
  });

  it("rejects wrong-platform hosts (github URL in linkedin slot)", () => {
    expect(sanitizeProfileLinks({ linkedin: "https://github.com/x" })).toEqual({});
  });

  it("rejects lookalike hostnames (evil-linkedin.com)", () => {
    expect(sanitizeProfileLinks({ linkedin: "https://evil-linkedin.com/x" })).toEqual({});
    // But legitimate subdomains pass:
    expect(sanitizeProfileLinks({ linkedin: "https://docs.linkedin.com/x" })?.linkedin).toBeTruthy();
  });

  it("rejects internal/private destinations even in custom/website slots", () => {
    for (const url of [
      "https://localhost/admin",
      "https://127.0.0.1/",
      "https://192.168.1.1/",
      "https://service.internal/",
      "https://[::1]/",
    ]) {
      expect(sanitizeProfileLinks({ custom: url }), url).toEqual({});
      expect(sanitizeProfileLinks({ website: url }), url).toEqual({});
    }
  });

  it("allows any public https host for website/custom slots", () => {
    expect(sanitizeProfileLinks({ website: "https://nyxen.in" })?.website).toBe(
      "https://nyxen.in"
    );
    expect(sanitizeProfileLinks({ custom: "https://blog.example.dev/posts" })?.custom).toBe(
      "https://blog.example.dev/posts"
    );
  });

  it("drops unknown keys and control-character values", () => {
    const out = sanitizeProfileLinks({
      uid: "attacker-uid", // unknown key — ignored
      github: "https://github.com/ok\u0000 injected",
    });
    expect(out).toEqual({});
  });

  it("empty object means 'clear all links'", () => {
    expect(sanitizeProfileLinks({})).toEqual({});
  });

  it("exposes exactly the seven supported keys", () => {
    expect([...PROFILE_LINK_KEYS].sort()).toEqual(
      ["custom", "github", "instagram", "linkedin", "website", "x", "youtube"].sort()
    );
  });

  it("drops absurdly long values instead of persisting them (§5 reject oversized)", () => {
    const out = sanitizeProfileLinks({
      website: `https://example.com/${"a".repeat(1000)}`,
    });
    expect(out).toEqual({});
  });
});
