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
  type LibraryTrust,
} from "../src/content/resource-library";

/**
 * Resource Library curation regressions:
 *  - between 20 and 35 curated entries, no duplicate ids/URLs/titles
 *  - every URL is https and belongs to a known authoritative host
 *  - honest free/free-tier labelling; `official` only on real official sources
 *  - valid categories/types/marks, non-empty descriptions
 *  - 6 featured START HERE entries in order 1–6
 *  - pure filtering (search over title/source/description/tags/category)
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
  "www.sitemaps.org",
  "ogp.me",
  "www.youtube.com",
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
  "www.sitemaps.org",
  "www.rfc-editor.org", // IETF — official RFC standards body
  "ogp.me", // Open Graph Protocol official standards body
  "www.youtube.com", // Official Google Search Central video channel
]);

const CATEGORIES: Array<LibraryCategory | "all"> = [
  "all",
  "seo",
  "aeo",
  "geo",
  "accessibility",
  "performance",
  "structured-data",
  "tools",
  "videos",
];

const TRUST_LEVELS: LibraryTrust[] = [
  "OFFICIAL",
  "STANDARD",
  "EDUCATIONAL",
  "TOOL",
  "VIDEO",
  "FIRST-PARTY",
];

const TYPES: LibraryType[] = [
  "Free tool",
  "Official guide",
  "Guide",
  "Standard",
  "Reference",
  "Checklist",
  "Video",
  "Course",
];

describe("resource library curation", () => {
  it("contains between 20 and 35 curated resources", () => {
    expect(RESOURCE_LIBRARY.length).toBeGreaterThanOrEqual(20);
    expect(RESOURCE_LIBRARY.length).toBeLessThanOrEqual(35);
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

  it("labels `official` truthfully based on the publisher domain or official source", () => {
    for (const r of RESOURCE_LIBRARY) {
      if (!r.url.startsWith("http")) continue;
      const host = new URL(r.url).hostname;
      if (r.official) {
        expect(OFFICIAL_HOSTS.has(host), `${r.id} official on ${host}`).toBe(true);
      }
    }
  });

  it("uses only honest free-status and trust labels", () => {
    for (const r of RESOURCE_LIBRARY) {
      expect(["Free", "Free tier"], r.id).toContain(r.freeStatus);
      expect(TRUST_LEVELS, r.id).toContain(r.trust);
    }
    // WebAIM WAVE's site-wide reports are paid → must be labelled Free tier.
    const wave = getLibraryResource("wave-tool")!;
    expect(wave.freeStatus).toBe("Free tier");
  });

  it("every entry has a complete record", () => {
    for (const r of RESOURCE_LIBRARY) {
      expect(r.title.length, r.id).toBeGreaterThan(0);
      expect(r.source.length, r.id).toBeGreaterThan(0);
      expect(r.description.length, r.id).toBeGreaterThan(25);
      expect(r.whyItMatters.length, r.id).toBeGreaterThan(25);
      expect(r.whatItHelps.length, r.id).toBeGreaterThanOrEqual(2);
      expect(CATEGORIES, `${r.id} category`).toContain(r.category);
      expect(TYPES, `${r.id} type`).toContain(r.type);
      expect(r.tags.length, r.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("covers core categories with multiple resources each", () => {
    for (const cat of ["seo", "aeo", "geo", "performance", "accessibility", "videos"] as LibraryCategory[]) {
      const n = filterLibrary(RESOURCE_LIBRARY, cat, "").length;
      expect(n, cat).toBeGreaterThanOrEqual(2);
    }
  });

  it("exposes all required category filters", () => {
    expect(LIBRARY_CATEGORIES.map((c) => c.id)).toEqual([
      "all",
      "seo",
      "aeo",
      "geo",
      "accessibility",
      "performance",
      "structured-data",
      "tools",
      "videos",
    ]);
  });

  it("highlights 6 curated START HERE entries in order 1–6", () => {
    expect(START_HERE.map((r) => r.featuredOrder)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(START_HERE[0].id).toBe("google-search-central");
    expect(START_HERE[1].id).toBe("google-search-console");
    expect(START_HERE[2].id).toBe("google-rich-results-test");
    expect(START_HERE[3].id).toBe("schema-org");
    expect(START_HERE[4].id).toBe("nyxen-seo-geo-aeo-visibility-triad");
    expect(START_HERE[5].id).toBe("google-js-seo-video");
  });
});

describe("filtering & helpers", () => {
  const all = RESOURCE_LIBRARY;

  it("filterLibrary matches title, source, description, tags and type", () => {
    expect(filterLibrary(all, "all", "lighthouse").map((r) => r.id)).toContain("lighthouse");
    expect(filterLibrary(all, "all", "webaim").map((r) => r.id)).toContain("wave-tool"); // source
    expect(filterLibrary(all, "all", "contrast").map((r) => r.id)).toContain("wave-tool"); // tag
    expect(filterLibrary(all, "all", "video").length).toBeGreaterThanOrEqual(3); // type
  });

  it("category filtering handles specialized filters like tools, videos, and structured-data", () => {
    const tools = filterLibrary(all, "tools", "");
    expect(tools.length).toBeGreaterThanOrEqual(5);

    const videos = filterLibrary(all, "videos", "");
    expect(videos.length).toBeGreaterThanOrEqual(3);

    const sdata = filterLibrary(all, "structured-data", "");
    expect(sdata.length).toBeGreaterThanOrEqual(3);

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
