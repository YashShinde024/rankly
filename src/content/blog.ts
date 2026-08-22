/**
 * Blog post registry.
 *
 * Future posts: add an entry here and a corresponding file under
 * `src/content/posts/<slug>.mdx` (or extend this module with rendered
 * content). The listing page renders whatever exists — never fake data.
 */

export interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  readingMinutes: number;
  tag: "seo" | "aeo" | "geo" | "product";
}

export const BLOG_POSTS: BlogPostMeta[] = [];
