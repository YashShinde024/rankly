import { describe, it, expect } from "vitest";
import { ANALYZER_PAGES, ANALYZER_SLUGS, analyzerMetadata } from "@/content/analyzer-pages";
import { BLOG_POSTS, getBlogPost } from "@/content/blog";
import { RESOURCE_LIBRARY } from "@/content/resource-library";
import { HOMEPAGE_FAQS } from "@/content/homepage-faqs";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("Rankly Self-Optimization & Entity Audit", () => {
  describe("1. Technical SEO & Metadata", () => {
    it("provides valid robots.txt configuration with sitemap", () => {
      const r = robots();
      expect(r.rules).toBeDefined();
      expect(r.sitemap).toBe("https://rankly.nyxen.in/sitemap.xml");

      const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
      const byAgent = (agent: string) =>
        rules.find((rule) => rule.userAgent === agent);

      for (const agent of ["OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Google-Extended"]) {
        const rule = byAgent(agent);
        expect(rule).toBeDefined();
        expect(rule?.allow).toBe("/");
        expect(rule?.disallow).toEqual(expect.arrayContaining(["/api/", "/account", "/my-reports"]));
      }
    });

    it("generates comprehensive sitemap with all public pages, blog posts, and resources", () => {
      const sm = sitemap();
      const urls = sm.map((entry) => entry.url);

      // Core pages
      expect(urls).toContain("https://rankly.nyxen.in/");
      expect(urls).toContain("https://rankly.nyxen.in/website-analyzer");
      expect(urls).toContain("https://rankly.nyxen.in/seo-analyzer");
      expect(urls).toContain("https://rankly.nyxen.in/aeo-analyzer");
      expect(urls).toContain("https://rankly.nyxen.in/geo-analyzer");
      expect(urls).toContain("https://rankly.nyxen.in/seo-audit");
      expect(urls).toContain("https://rankly.nyxen.in/aeo-audit");
      expect(urls).toContain("https://rankly.nyxen.in/geo-audit");
      expect(urls).toContain("https://rankly.nyxen.in/ai-visibility");
      expect(urls).toContain("https://rankly.nyxen.in/blog");
      expect(urls).toContain("https://rankly.nyxen.in/resources");
      expect(urls).toContain("https://rankly.nyxen.in/legal");

      // Sitemap hygiene: canonical public URLs only.
      expect(urls.every((url) => !url.includes("?"))).toBe(true);
      expect(urls).not.toContain(
        "https://rankly.nyxen.in/resources/library/rankly-entity-clarity-guide"
      );
      expect(urls).not.toContain(
        "https://rankly.nyxen.in/resources/library/rankly-ai-discoverability-checklist"
      );

      // Blog posts
      expect(urls).toContain("https://rankly.nyxen.in/blog/why-we-built-rankly");
      expect(urls).toContain("https://rankly.nyxen.in/blog/seo-vs-aeo-vs-geo-guide");

      // Resources count
      expect(urls.length).toBeGreaterThanOrEqual(35);
    });

    it("ensures all 8 analyzer pages have optimal metadata titles and descriptions", () => {
      const titles = new Set<string>();
      const descriptions = new Set<string>();

      for (const slug of ANALYZER_SLUGS) {
        const meta = analyzerMetadata(slug);
        expect(meta.title).toBeDefined();
        expect(meta.description).toBeDefined();

        const title = meta.title as string;
        const desc = meta.description as string;

        expect(title.length).toBeGreaterThanOrEqual(20);
        expect(desc.length).toBeGreaterThanOrEqual(100);
        expect(desc.length).toBeLessThanOrEqual(170);
        expect(meta.alternates?.canonical).toBe(`/${slug}`);

        titles.add(title);
        descriptions.add(desc);
      }

      // No duplicate titles or descriptions among the 8 pages
      expect(titles.size).toBe(8);
      expect(descriptions.size).toBe(8);
    });
  });

  describe("2. AEO Question Coverage & Answer Architecture", () => {
    it("ensures each analyzer page defines question headings and self-contained answer blocks", () => {
      for (const slug of ANALYZER_SLUGS) {
        const page = ANALYZER_PAGES[slug];
        expect(page.definition.heading).toMatch(/\?$/);
        expect(page.definition.body.length).toBeGreaterThanOrEqual(60);

        expect(page.faqs.length).toBeGreaterThanOrEqual(3);
        for (const faq of page.faqs) {
          expect(faq.question).toMatch(/\?$/);
          expect(faq.answer.length).toBeGreaterThanOrEqual(40);
        }
      }
    });

    it("ensures homepage FAQs have complete question-answer pairs", () => {
      expect(HOMEPAGE_FAQS.length).toBeGreaterThanOrEqual(7);
      for (const faq of HOMEPAGE_FAQS) {
        expect(faq.q).toMatch(/\?$/);
        expect(faq.a.length).toBeGreaterThanOrEqual(50);
      }
    });
  });

  describe("3. Search Intent & Page Differentiation", () => {
    it("ensures all 8 pages have distinct H1s, definitions, and checks", () => {
      const h1s = new Set<string>();
      const definitions = new Set<string>();

      for (const slug of ANALYZER_SLUGS) {
        const page = ANALYZER_PAGES[slug];
        h1s.add(page.h1);
        definitions.add(page.definition.body);
        expect(page.checks.length).toBeGreaterThanOrEqual(3);
      }

      expect(h1s.size).toBe(8);
      expect(definitions.size).toBe(8);
    });

    it("verifies internal link graph connects all analyzer and audit pages", () => {
      for (const slug of ANALYZER_SLUGS) {
        const page = ANALYZER_PAGES[slug];
        expect(page.relatedSlugs.length).toBeGreaterThanOrEqual(3);
        for (const rel of page.relatedSlugs) {
          expect(ANALYZER_SLUGS).toContain(rel);
        }
      }
    });
  });

  describe("4. GEO & Entity Corroboration", () => {
    it("maintains consistent Nyxen parent organization and Rankly branding", () => {
      for (const slug of ANALYZER_SLUGS) {
        const page = ANALYZER_PAGES[slug];
        expect(page.eyebrow).toContain("Rankly");
      }
    });

    it("verifies the foundational and authority blog articles have authentic metadata and depth", () => {
      expect(BLOG_POSTS.length).toBeGreaterThanOrEqual(6);

      const a1 = getBlogPost("why-we-built-rankly");
      expect(a1).toBeDefined();
      expect(a1?.title).toContain("Why We Built Rankly");
      expect(a1?.author.name).toBe("Yash Shinde");
      expect(a1?.readingMinutes).toBeGreaterThanOrEqual(5);

      const a2 = getBlogPost("seo-vs-aeo-vs-geo-guide");
      expect(a2).toBeDefined();
      expect(a2?.title).toContain("SEO, AEO and GEO");
      expect(a2?.author.name).toBe("Yash Shinde");
      expect(a2?.readingMinutes).toBeGreaterThanOrEqual(5);

      const aeoArticle = getBlogPost("what-is-answer-engine-optimization-aeo-guide");
      expect(aeoArticle).toBeDefined();
      expect(aeoArticle?.title).toContain("What Is Answer Engine Optimization (AEO)?");
      expect(aeoArticle?.author.name).toBe("Yash Shinde");

      const seoArticle = getBlogPost("technical-seo-audit-guide");
      expect(seoArticle).toBeDefined();
      expect(seoArticle?.title).toContain("Technical SEO Audit");
      expect(seoArticle?.author.name).toBe("Yash Shinde");

      const geoArticle = getBlogPost("generative-engine-optimization-geo-guide");
      expect(geoArticle).toBeDefined();
      expect(geoArticle?.title).toContain("Generative Engine Optimization (GEO)");
      expect(geoArticle?.author.name).toBe("Yash Shinde");

      const pillarArticle = getBlogPost("seo-vs-aeo-vs-geo-modern-website-visibility");
      expect(pillarArticle).toBeDefined();
      expect(pillarArticle?.title).toContain("SEO vs AEO vs GEO");
      expect(pillarArticle?.author.name).toBe("Yash Shinde");
    });

    it("includes the Nyxen external publication in the resource library", () => {
      const nyxenEntry = RESOURCE_LIBRARY.find((r) => r.id === "nyxen-seo-geo-aeo-visibility-triad");
      expect(nyxenEntry).toBeDefined();
      expect(nyxenEntry?.source).toBe("Nyxen");
      expect(nyxenEntry?.url).toBe("https://nyxen.in/blog/seo-geo-aeo-modern-website-visibility");
    });
  });
});
