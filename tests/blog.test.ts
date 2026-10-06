import { describe, it, expect } from "vitest";
import { BLOG_POSTS, getBlogPost } from "@/content/blog";
import { generateMetadata } from "@/app/blog/[slug]/page";
import sitemap from "@/app/sitemap";

describe("Rankly Editorial Blog & Content Authority Cluster", () => {
  it("contains all 9 articles (4 foundational/product + 5 long-form authority articles)", () => {
    expect(BLOG_POSTS).toHaveLength(9);
  });

  it("each article has unique slug, title, description, and author", () => {
    const slugs = new Set(BLOG_POSTS.map((p) => p.slug));
    const titles = new Set(BLOG_POSTS.map((p) => p.title.toLowerCase()));

    expect(slugs.size).toBe(9);
    expect(titles.size).toBe(9);

    for (const post of BLOG_POSTS) {
      expect(post.slug.length).toBeGreaterThan(5);
      expect(post.title.length).toBeGreaterThan(10);
      expect(post.description.length).toBeGreaterThan(30);
      expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(post.readingMinutes).toBeGreaterThan(0);
      expect(post.author.name).toBe("Yash Shinde");
      expect(post.blocks.length).toBeGreaterThanOrEqual(5);
      expect(post.relatedAnalyzers.length).toBeGreaterThanOrEqual(2);
      expect(post.relatedResources.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("Article 1 (AEO Guide) covers answer readiness, extraction mechanics, and links to AEO/GEO analyzers", () => {
    const p = getBlogPost("what-is-answer-engine-optimization-aeo-guide");
    expect(p).toBeDefined();
    expect(p!.title).toContain("What Is Answer Engine Optimization (AEO)?");
    expect(p!.tag).toBe("aeo");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(10);
    expect(p!.faq).toBeDefined();
    expect(p!.faq!.length).toBeGreaterThanOrEqual(3);

    // Verify sections
    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("What Is AEO"))).toBe(true);
    expect(headings.some((h) => h.includes("Different from Traditional SEO"))).toBe(true);
    expect(headings.some((h) => h.includes("Extract Content"))).toBe(true);
    expect(headings.some((h) => h.includes("What Makes Content Answer-Ready"))).toBe(true);
    expect(headings.some((h) => h.includes("Weak vs. Strong Direct Answers"))).toBe(true);
    expect(headings.some((h) => h.includes("FAQ Schema"))).toBe(true);
    expect(headings.some((h) => h.includes("Audit Answer Readiness"))).toBe(true);
    expect(headings.some((h) => h.includes("Cannot Guarantee"))).toBe(true);

    // Verify internal links
    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/aeo-analyzer");
    expect(analyzerHrefs).toContain("/aeo-audit");
    expect(analyzerHrefs).toContain("/geo-analyzer");
    expect(analyzerHrefs).toContain("/website-analyzer");

    const resourceHrefs = p!.relatedResources.map((r) => r.href);
    expect(resourceHrefs.some((h) => h.includes("nyxen-seo-geo-aeo-visibility-triad"))).toBe(true);
    expect(resourceHrefs.some((h) => h.includes("seo-vs-aeo-vs-geo-modern-website-visibility"))).toBe(true);
  });

  it("Article 2 (Technical SEO Audit) provides actionable checklist hierarchy and technical depth", () => {
    const p = getBlogPost("technical-seo-audit-guide");
    expect(p).toBeDefined();
    expect(p!.title).toContain("Technical SEO Audit");
    expect(p!.tag).toBe("seo");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(12);
    expect(p!.faq).toBeDefined();

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("What Is a Technical SEO Audit"))).toBe(true);
    expect(headings.some((h) => h.includes("Audit Hierarchy"))).toBe(true);
    expect(headings.some((h) => h.includes("Crawlability"))).toBe(true);
    expect(headings.some((h) => h.includes("Canonicalization"))).toBe(true);
    expect(headings.some((h) => h.includes("Robots.txt"))).toBe(true);
    expect(headings.some((h) => h.includes("XML Sitemap"))).toBe(true);
    expect(headings.some((h) => h.includes("Semantic Markup"))).toBe(true);
    expect(headings.some((h) => h.includes("Internal Link"))).toBe(true);
    expect(headings.some((h) => h.includes("Image Accessibility"))).toBe(true);
    expect(headings.some((h) => h.includes("Structured Data"))).toBe(true);
    expect(headings.some((h) => h.includes("Server Latency and Time to First Byte"))).toBe(true);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/seo-analyzer");
    expect(analyzerHrefs).toContain("/seo-audit");
    expect(analyzerHrefs).toContain("/website-analyzer");
  });

  it("Article 3 (GEO Guide) covers entity disambiguation, sameAs, and What GEO Can/Cannot Tell You", () => {
    const p = getBlogPost("generative-engine-optimization-geo-guide");
    expect(p).toBeDefined();
    expect(p!.title).toContain("Generative Engine Optimization (GEO)");
    expect(p!.tag).toBe("geo");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(12);
    expect(p!.faq).toBeDefined();

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("What Is Generative Engine Optimization"))).toBe(true);
    expect(headings.some((h) => h.includes("RAG Pipelines Process Web Content"))).toBe(true);
    expect(headings.some((h) => h.includes("Entity Clarity and Disambiguation"))).toBe(true);
    expect(headings.some((h) => h.includes("Organization Identity, WebSite Schema, and the Power of sameAs"))).toBe(true);
    expect(headings.some((h) => h.includes("Author Attribution"))).toBe(true);
    expect(headings.some((h) => h.includes("Data Structures"))).toBe(true);
    expect(headings.some((h) => h.includes("Factual Consistency"))).toBe(true);
    expect(headings.some((h) => h.includes("What GEO Can and Cannot Tell You"))).toBe(true);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/geo-analyzer");
    expect(analyzerHrefs).toContain("/geo-audit");
    expect(analyzerHrefs).toContain("/ai-visibility");
    expect(analyzerHrefs).toContain("/website-analyzer");
  });

  it("Article 4 (SEO vs AEO vs GEO Pillar) contains 15-point comparison table, case study, and implementation roadmap", () => {
    const p = getBlogPost("seo-vs-aeo-vs-geo-modern-website-visibility");
    expect(p).toBeDefined();
    expect(p!.title).toContain("SEO vs AEO vs GEO");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(14);
    expect(p!.faq).toBeDefined();

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("Three Visibility Layers Defined"))).toBe(true);
    expect(headings.some((h) => h.includes("Comparison: SEO vs. AEO vs. GEO"))).toBe(true);
    expect(headings.some((h) => h.includes("Case Study"))).toBe(true);
    expect(headings.some((h) => h.includes("Failure Modes"))).toBe(true);
    expect(headings.some((h) => h.includes("5-Stage Modern Visibility Implementation Roadmap"))).toBe(true);

    // Verify 15-point comparison table
    const tableBlock = p!.blocks.find((b) => b.type === "table") as { headers: string[]; rows: string[][] } | undefined;
    expect(tableBlock).toBeDefined();
    expect(tableBlock!.rows.length).toBeGreaterThanOrEqual(12);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/website-analyzer");
    expect(analyzerHrefs).toContain("/seo-analyzer");
    expect(analyzerHrefs).toContain("/aeo-analyzer");
    expect(analyzerHrefs).toContain("/geo-analyzer");

    const resourceHrefs = p!.relatedResources.map((r) => r.href);
    expect(resourceHrefs.some((h) => h.includes("what-is-answer-engine-optimization-aeo-guide"))).toBe(true);
    expect(resourceHrefs.some((h) => h.includes("technical-seo-audit-guide"))).toBe(true);
    expect(resourceHrefs.some((h) => h.includes("generative-engine-optimization-geo-guide"))).toBe(true);
  });

  it("Article 7 (Why Nyxen Built Rankly) explains evidence-first philosophy and separates measurable signals", () => {
    const p = getBlogPost("why-nyxen-built-rankly");
    expect(p).toBeDefined();
    expect(p!.title).toContain("Why Nyxen Built Rankly");
    expect(p!.tag).toBe("product");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(7);
    expect(p!.faq).toBeDefined();
    expect(p!.faq!.length).toBeGreaterThanOrEqual(3);

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("Why Single SEO Scores Are No Longer Enough"))).toBe(true);
    expect(headings.some((h) => h.includes("Three Surfaces Websites Must Satisfy"))).toBe(true);
    expect(headings.some((h) => h.includes("Explainable, Evidence-First System"))).toBe(true);
    expect(headings.some((h) => h.includes("Separating Measurable Signals from Unverifiable Claims"))).toBe(true);
    expect(headings.some((h) => h.includes("Product Philosophy"))).toBe(true);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/website-analyzer");
    expect(analyzerHrefs).toContain("/aeo-analyzer");
    expect(analyzerHrefs).toContain("/geo-analyzer");
  });

  it("Article 8 (Why Rankly Scoring System Improves Regularly) explains 2-3 month review cadence and versioning", () => {
    const p = getBlogPost("why-rankly-scoring-system-improves-regularly");
    expect(p).toBeDefined();
    expect(p!.title).toContain("Why Rankly's Scoring System Improves Every 2–3 Months");
    expect(p!.tag).toBe("product");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(7);
    expect(p!.faq).toBeDefined();
    expect(p!.faq!.length).toBeGreaterThanOrEqual(3);

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("Why Website Auditing Standards Must Evolve"))).toBe(true);
    expect(headings.some((h) => h.includes("Why Score Changes Are Versioned"))).toBe(true);
    expect(headings.some((h) => h.includes("Why Certification Requires the Current Supported Rubric"))).toBe(true);
    expect(headings.some((h) => h.includes("What to Expect When Rankly Refines Its Rubric"))).toBe(true);
    expect(headings.some((h) => h.includes("Continuous Improvement vs. The Myth of Permanent Perfection"))).toBe(true);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/seo-analyzer");
    expect(analyzerHrefs).toContain("/aeo-analyzer");
    expect(analyzerHrefs).toContain("/geo-analyzer");
  });

  it("Article 9 (Why AI Search Can't Find Your Website) covers technical discoverability and linking", () => {
    const p = getBlogPost("why-ai-search-cant-find-your-website");
    expect(p).toBeDefined();
    expect(p!.title).toContain("Why AI Search Can’t Find Your Website");
    expect(p!.tag).toBe("geo");
    expect(p!.readingMinutes).toBeGreaterThanOrEqual(14);
    expect(p!.faq).toBeDefined();
    expect(p!.faq!.length).toBeGreaterThanOrEqual(3);

    const headings = p!.blocks.filter((b) => b.type === "h2").map((h) => (h as { text: string }).text);
    expect(headings.some((h) => h.includes("What “AI Search Visibility” Actually Means"))).toBe(true);
    expect(headings.some((h) => h.includes("robots.txt vs. noindex"))).toBe(true);
    expect(headings.some((h) => h.includes("Googlebot, OAI-SearchBot and AI Search Crawlers"))).toBe(true);
    expect(headings.some((h) => h.includes("Why a Valid XML Sitemap Matters"))).toBe(true);
    expect(headings.some((h) => h.includes("Canonical URLs and Duplicate Content"))).toBe(true);
    expect(headings.some((h) => h.includes("Server Status, 403/429 Errors"))).toBe(true);
    expect(headings.some((h) => h.includes("JavaScript Rendering"))).toBe(true);
    expect(headings.some((h) => h.includes("Structured Data and Entity Clarity"))).toBe(true);
    expect(headings.some((h) => h.includes("Organization, Person and Product Identity Consistency"))).toBe(true);
    expect(headings.some((h) => h.includes("Author and Publisher Attribution"))).toBe(true);
    expect(headings.some((h) => h.includes("Why AI Citation Cannot Be Guaranteed"))).toBe(true);
    expect(headings.some((h) => h.includes("Practical AI-Search Discoverability Checklist"))).toBe(true);
    expect(headings.some((h) => h.includes("How to Audit These Signals with Rankly"))).toBe(true);

    const analyzerHrefs = p!.relatedAnalyzers.map((a) => a.href);
    expect(analyzerHrefs).toContain("/seo-analyzer");
    expect(analyzerHrefs).toContain("/aeo-analyzer");
    expect(analyzerHrefs).toContain("/geo-analyzer");
    expect(analyzerHrefs).toContain("/website-analyzer");

    const resourceHrefs = p!.relatedResources.map((r) => r.href);
    expect(resourceHrefs).toContain("/resources/seo/technical-seo-checklist");
    expect(resourceHrefs).toContain("/resources/geo/ai-discoverability-checklist");
  });

  it("generates correct metadata for all blog post pages", async () => {
    for (const post of BLOG_POSTS) {
      const meta = await generateMetadata({
        params: Promise.resolve({ slug: post.slug }),
      });
      expect(meta.title).toContain(post.title);
      expect(meta.description).toBe(post.description);
      expect(meta.alternates?.canonical).toBe(`/blog/${post.slug}`);
      expect((meta.openGraph as Record<string, unknown>)?.type).toBe("article");
      expect(meta.robots).toEqual({ index: true, follow: true });
    }
  });

  it("includes all 8 blog post URLs in sitemap.ts", () => {
    const map = sitemap();
    const urls = map.map((entry) => entry.url);

    expect(urls).toContain("https://rankly.nyxen.in/blog");
    for (const post of BLOG_POSTS) {
      expect(urls).toContain(`https://rankly.nyxen.in/blog/${post.slug}`);
    }
  });
});
