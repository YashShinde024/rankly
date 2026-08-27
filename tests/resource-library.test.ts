import { describe, it, expect } from "vitest";
import {
  RESOURCE_LIBRARY,
  START_HERE,
  LIBRARY_CATEGORIES,
  filterLibrary,
  getLibraryResource,
  libraryHref,
  relatedResources,
  type LibraryCategory,
  type LibraryType,
} from "../src/content/resource-library";

/**
 * Resource Library curation regressions:
 *  - exactly 20–25 entries, no duplicate ids/URLs/titles
 *  - every URL is https and belongs to a known authoritative host
 *  - honest free/free-tier labelling; `official` only on real official sources
 *  - valid categories/types/marks, non-empty descriptions
 *  - four featured START HERE entries
 *  - pure filtering (search over title/source/description/tags)
 */

const ALLOWED_HOSTS = new Set([
  "developers.google.com",
  "search.google.com",
  "pagespeed.web.dev",
  "web.dev",
  "www.bing.com",
  "schema.org",
  "www.w3.org",
  "www.rfc-editor.org",
  "validator.w3.org",
  "developer.chrome.com",
  "wave.webaim.org",
  "developer.mozilla.org",
  "nyxen.in",
]);

const OFFICIAL_HOSTS = new Set([
  "developers.google.com",
  "search.google.com",
  "pagespeed.web.dev",
  "web.dev",
  "www.bing.com",
  "schema.org",
  "www.w3.org",
  "validator.w3.org",
  "developer.chrome.com", // Chrome DevTools team — official Google documentation
  "nyxen.in", // Nyxen studio — official Rankly publisher documentation
]);

const CATEGORIES: Array<LibraryCategory | "all"> = [
  "all",
  "seo",
  "aeo",
  "geo",
  "performance",
  "accessibility",
];

const TYPES: LibraryType[] = [
  "Free tool",
  "Official guide",
  "Guide",
  "Standard",
  "Reference",
  "Checklist",
];

describe("resource library curation", () => {
  it("contains between 20 and 25 curated resources", () => {
    expect(RESOURCE_LIBRARY.length).toBeGreaterThanOrEqual(20);
    expect(RESOURCE_LIBRARY.length).toBeLessThanOrEqual(25);
  });

  it("has no duplicate ids, URLs or titles", () => {
    const ids = new Set(RESOURCE_LIBRARY.map((r) => r.id));
    const urls = new Set(RESOURCE_LIBRARY.map((r) => r.url));
    const titles = new Set(RESOURCE_LIBRARY.map((r) => r.title.toLowerCase()));
    expect(ids.size).toBe(RESOURCE_LIBRARY.length);
    expect(urls.size).toBe(RESOURCE_LIBRARY.length);
    expect(titles.size).toBe(RESOURCE_LIBRARY.length);
  });

  it("every external URL is https and hosted by an allowed authoritative domain", () => {
    for (const r of RESOURCE_LIBRARY) {
      if (!r.url.startsWith("http")) continue; // internal Rankly guide links
      let parsed: URL;
      try {
        parsed = new URL(r.url);
      } catch {
        throw new Error(`Unparseable URL for ${r.id}: ${r.url}`);
      }
      expect(parsed.protocol, r.id).toBe("https:");
      expect(ALLOWED_HOSTS.has(parsed.hostname), `${r.id} → ${parsed.hostname}`).toBe(true);
    }
  });

  it("labels `official` truthfully based on the publisher domain", () => {
    for (const r of RESOURCE_LIBRARY) {
      if (!r.url.startsWith("http")) continue;
      const host = new URL(r.url).hostname;
      expect(r.official, r.id).toBe(OFFICIAL_HOSTS.has(host));
    }
  });

  it("uses only honest free-status labels", () => {
    for (const r of RESOURCE_LIBRARY) {
      expect(["Free", "Free tier"], r.id).toContain(r.freeStatus);
    }
    // WebAIM WAVE's site-wide reports are paid → must be labelled Free tier.
    const wave = getLibraryResource("wave-tool")!;
    expect(wave.freeStatus).toBe("Free tier");
  });

  it("every entry has a complete record", () => {
    for (const r of RESOURCE_LIBRARY) {
      expect(r.title.length, r.id).toBeGreaterThan(0);
      expect(r.source.length, r.id).toBeGreaterThan(0);
      expect(r.description.length, r.id).toBeGreaterThan(30);
      expect(r.whyItMatters.length, r.id).toBeGreaterThan(30);
      expect(r.whatItHelps.length, r.id).toBeGreaterThanOrEqual(2);
      expect(CATEGORIES, `${r.id} category`).toContain(r.category);
      expect(TYPES, `${r.id} type`).toContain(r.type);
      expect(r.tags.length, r.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("covers all five categories with at least two resources each", () => {
    for (const cat of ["seo", "aeo", "geo", "performance", "accessibility"] as LibraryCategory[]) {
      const n = RESOURCE_LIBRARY.filter((r) => r.category === cat).length;
      expect(n, cat).toBeGreaterThanOrEqual(2);
    }
  });

  it("exposes exactly the required category filters (no bloat)", () => {
    expect(LIBRARY_CATEGORIES.map((c) => c.id)).toEqual([
      "all",
      "seo",
      "aeo",
      "geo",
      "performance",
      "accessibility",
    ]);
  });

  it("highlights exactly four START HERE entries in order 1–4", () => {
    expect(START_HERE.map((r) => r.featuredOrder)).toEqual([1, 2, 3, 4]);
    // The prescribed concepts: Understand Search / Measure Search /
    // Check Structure / Measure Performance.
    expect(START_HERE[0].id).toBe("google-search-central");
    expect(START_HERE[1].id).toBe("google-search-console");
    expect(["schema-org", "google-rich-results-test"]).toContain(START_HERE[2].id);
    expect(START_HERE[3].id).toBe("pagespeed-insights");
  });
});

describe("filtering & helpers", () => {
  const all = RESOURCE_LIBRARY;

  it("filterLibrary matches title, source, description and tags", () => {
    expect(filterLibrary(all, "all", "lighthouse").map((r) => r.id)).toContain("lighthouse");
    expect(filterLibrary(all, "all", "webaim").map((r) => r.id)).toContain("wave-tool"); // source
    expect(filterLibrary(all, "all", "contrast").map((r) => r.id)).toContain("wave-tool"); // tag
  });

  it("category filtering is exact", () => {
    const perf = filterLibrary(all, "performance", "");
    expect(perf.length).toBeGreaterThan(0);
    expect(perf.every((r) => r.category === "performance")).toBe(true);
    expect(filterLibrary(all, "all", "").length).toBe(all.length);
  });

  it("libraryHref is stable and detail lookups round-trip", () => {
    for (const r of all) {
      expect(getLibraryResource(libraryHref(r).split("/").pop()!)?.id).toBe(r.id);
    }
    expect(getLibraryResource("does-not-exist")).toBeNull();
  });

  it("relatedResources excludes self and never exceeds n", () => {
    const base = getLibraryResource("schema-org")!;
    const related = relatedResources(base, 3);
    expect(related.length).toBeLessThanOrEqual(3);
    expect(related.every((r) => r.id !== base.id)).toBe(true);
    // Same-category entries come first.
    expect(related[0].category).toBe(base.category);
  });
});
