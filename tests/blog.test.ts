import { describe, it, expect } from "vitest";
import { BLOG_POSTS, getBlogPost } from "@/content/blog";
import sitemap from "@/app/sitemap";

describe("Rankly Editorial Blog", () => {
  it("contains exactly two original articles supporting analyzer architecture", () => {
    expect(BLOG_POSTS).toHaveLength(2);
  });

  it("each article has unique slug, title, description, and author", () => {
    const slugs = new Set(BLOG_POSTS.map((p) => p.slug));
    const titles = new Set(BLOG_POSTS.map((p) => p.title.toLowerCase()));

    expect(slugs.size).toBe(2);
    expect(titles.size).toBe(2);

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

  it("Article 1 covers SEO vs AEO vs GEO and links to analyzers", () => {
    const p1 = getBlogPost("seo-vs-aeo-vs-geo-optimization");
    expect(p1).toBeDefined();
    expect(p1!.title).toContain("SEO vs AEO vs GEO");
    expect(p1!.relatedAnalyzers.map((a) => a.href)).toContain("/seo-analyzer");
    expect(p1!.relatedAnalyzers.map((a) => a.href)).toContain("/aeo-analyzer");
    expect(p1!.relatedAnalyzers.map((a) => a.href)).toContain("/geo-analyzer");
    expect(p1!.relatedAnalyzers.map((a) => a.href)).toContain("/website-analyzer");
  });

  it("Article 2 covers How AI Systems Understand a Website and links to GEO/AEO/AI visibility", () => {
    const p2 = getBlogPost("how-ai-systems-understand-websites");
    expect(p2).toBeDefined();
    expect(p2!.title).toContain("How AI Systems Understand a Website");
    expect(p2!.relatedAnalyzers.map((a) => a.href)).toContain("/geo-analyzer");
    expect(p2!.relatedAnalyzers.map((a) => a.href)).toContain("/aeo-analyzer");
    expect(p2!.relatedAnalyzers.map((a) => a.href)).toContain("/ai-visibility");
  });

  it("includes all blog post URLs in sitemap.ts", () => {
    const map = sitemap();
    const urls = map.map((entry) => entry.url);

    expect(urls).toContain("https://rankly.nyxen.in/blog");
    for (const post of BLOG_POSTS) {
      expect(urls).toContain(`https://rankly.nyxen.in/blog/${post.slug}`);
    }
  });
});
