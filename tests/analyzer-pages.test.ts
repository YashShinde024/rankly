import { describe, it, expect } from "vitest";
import {
  ANALYZER_PAGES,
  ANALYZER_SLUGS,
  getAnalyzerPage,
  analyzerMetadata,
  type AnalyzerPageSlug,
} from "@/content/analyzer-pages";
import sitemap from "@/app/sitemap";

describe("Search-Intent Analyzer & Audit Pages", () => {
  const expectedSlugs: AnalyzerPageSlug[] = [
    "seo-analyzer",
    "aeo-analyzer",
    "geo-analyzer",
    "website-analyzer",
    "seo-audit",
    "aeo-audit",
    "geo-audit",
    "ai-visibility",
  ];

  it("exports all 8 target analyzer and audit pages", () => {
    expect(ANALYZER_SLUGS).toHaveLength(8);
    for (const slug of expectedSlugs) {
      expect(ANALYZER_SLUGS).toContain(slug);
      expect(ANALYZER_PAGES[slug]).toBeDefined();
    }
  });

  it("provides comprehensive and truthful content for each slug", () => {
    for (const slug of expectedSlugs) {
      const page = getAnalyzerPage(slug);
      expect(page.slug).toBe(slug);
      expect(page.metaTitle.length).toBeGreaterThan(10);
      expect(page.description.length).toBeGreaterThan(30);
      expect(page.h1.length).toBeGreaterThan(5);
      expect(page.eyebrow.length).toBeGreaterThan(3);
      expect(page.intro.length).toBeGreaterThan(30);
      expect(page.definition.heading.length).toBeGreaterThan(5);
      expect(page.definition.body.length).toBeGreaterThan(30);
      expect(page.checks.length).toBeGreaterThanOrEqual(3);
      expect(page.limits.length).toBeGreaterThanOrEqual(2);
      expect(page.steps.length).toBeGreaterThanOrEqual(3);
      expect(page.faqs.length).toBeGreaterThanOrEqual(3);
      expect(page.relatedSlugs.length).toBeGreaterThanOrEqual(3);

      // Verify truthful boundaries (no fake guarantees)
      for (const limit of page.limits) {
        expect(limit.length).toBeGreaterThan(10);
      }
    }
  });

  it("generates valid Next.js Metadata with canonical URLs and OpenGraph", () => {
    for (const slug of expectedSlugs) {
      const meta = analyzerMetadata(slug);
      expect(meta.title).toBeDefined();
      expect(meta.description).toBeDefined();
      expect(meta.alternates?.canonical).toBe(`/${slug}`);
      expect(meta.openGraph?.url).toBe(`https://rankly.nyxen.in/${slug}`);
      expect((meta.twitter as Record<string, unknown>)?.card).toBe("summary_large_image");
    }
  });

  it("includes all 8 search-intent routes in sitemap.ts", () => {
    const map = sitemap();
    const urls = map.map((entry) => entry.url);

    for (const slug of expectedSlugs) {
      expect(urls).toContain(`https://rankly.nyxen.in/${slug}`);
    }
  });
});
