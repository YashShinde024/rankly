import { describe, it, expect } from "vitest";
import sitemap from "@/app/sitemap";
import { ANALYZER_SLUGS } from "@/content/analyzer-pages";
import { BLOG_POSTS } from "@/content/blog";
import { RESOURCES, resourceHref } from "@/content/resources";
import { RESOURCE_LIBRARY } from "@/content/resource-library";

describe("Sitemap Canonical & Hygiene Regressions", () => {
  const sm = sitemap();
  const urls = sm.map((entry) => entry.url);

  it("contains only unique URLs (no duplicate entries)", () => {
    const unique = new Set(urls);
    expect(unique.size).toBe(urls.length);
  });

  it("contains no query strings or hash fragments", () => {
    for (const url of urls) {
      expect(url).not.toContain("?");
      expect(url).not.toContain("#");
    }
  });

  it("contains no known redirect aliases or library redirect paths", () => {
    // Entries in RESOURCE_LIBRARY that start with / (first-party) redirect to /resources/...
    const redirectEntries = RESOURCE_LIBRARY.filter((r) => !r.url.startsWith("http"));
    for (const r of redirectEntries) {
      expect(urls).not.toContain(`https://rankly.nyxen.in/resources/library/${r.id}`);
    }

    // Explicit check for known redirect IDs
    expect(urls).not.toContain("https://rankly.nyxen.in/resources/library/rankly-entity-clarity-guide");
    expect(urls).not.toContain("https://rankly.nyxen.in/resources/library/rankly-ai-discoverability-checklist");
    expect(urls).not.toContain("https://rankly.nyxen.in/resources/library/rankly-content-context-guide");
  });

  it("contains no private or authentication routes", () => {
    const privatePrefixes = [
      "/api",
      "/account",
      "/my-reports",
      "/onboarding",
      "/login",
      "/signup",
      "/forgot-password",
      "/certificate/", // individual dynamic certificates carry noindex
      "/audit/",       // ephemeral audit reports carry noindex/omitted
    ];

    for (const url of urls) {
      const path = new URL(url).pathname;
      for (const prefix of privatePrefixes) {
        expect(path.startsWith(prefix)).toBe(false);
      }
    }
  });

  it("contains all expected canonical public routes", () => {
    const expectedCore = [
      "https://rankly.nyxen.in/",
      "https://rankly.nyxen.in/about",
      "https://rankly.nyxen.in/verified",
      "https://rankly.nyxen.in/how-it-works",
      "https://rankly.nyxen.in/resources",
      "https://rankly.nyxen.in/blog",
      "https://rankly.nyxen.in/contact",
      "https://rankly.nyxen.in/legal",
    ];

    for (const u of expectedCore) {
      expect(urls).toContain(u);
    }

    // All analyzer slugs
    for (const slug of ANALYZER_SLUGS) {
      expect(urls).toContain(`https://rankly.nyxen.in/${slug}`);
    }

    // All blog articles including new technical discoverability guide
    for (const post of BLOG_POSTS) {
      expect(urls).toContain(`https://rankly.nyxen.in/blog/${post.slug}`);
    }

    // All resources
    for (const r of RESOURCES) {
      expect(urls).toContain(`https://rankly.nyxen.in${resourceHref(r)}`);
    }
  });
});
