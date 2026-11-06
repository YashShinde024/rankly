import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, Clock, User, List } from "lucide-react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { BLOG_POSTS, getBlogPost, BlogHeading } from "@/content/blog";
import { JsonLd } from "@/components/seo/json-ld";
import { BannerAd, ResponsiveLeaderboardPair, ResponsiveCompactPair } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";

const SITE_URL = "https://rankly.nyxen.in";

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return {};

  const canonicalUrl = `${SITE_URL}/blog/${post.slug}`;

  return {
    title: `${post.title} | Rankly Blog`,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: `${post.title} | Rankly`,
      description: post.description,
      url: canonicalUrl,
      type: "article",
      siteName: "Rankly",
      publishedTime: post.date,
      authors: [post.author.name],
      images: [
        {
          url: "/branding/og-image.png",
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${post.title} | Rankly`,
      description: post.description,
      images: ["/branding/og-image.png"],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${SITE_URL}/blog/${post.slug}#article`,
        headline: post.title,
        description: post.description,
        datePublished: post.date,
        dateModified: post.date,
        image: `${SITE_URL}/branding/og-image.png`,
        author: {
          "@id": `${SITE_URL}/#founder`,
          "@type": "Person",
          name: post.author.name,
          url: "https://yashshinde.is-a.dev",
        },
        publisher: {
          "@id": `${SITE_URL}/#organization`,
          "@type": "Organization",
          name: "Rankly",
          url: SITE_URL,
        },
        isPartOf: { "@id": `${SITE_URL}/#website` },
        articleSection: post.tag,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": `${SITE_URL}/blog/${post.slug}`,
        },
        url: `${SITE_URL}/blog/${post.slug}`,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Blog",
            item: `${SITE_URL}/blog`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: post.title,
            item: `${SITE_URL}/blog/${post.slug}`,
          },
        ],
      },
      ...(post.faq && post.faq.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: post.faq.map((f) => ({
                "@type": "Question",
                name: f.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: f.answer,
                },
              })),
            },
          ]
        : []),
    ],
  };

  const formattedDate = new Date(post.date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const h2Headings = post.blocks.filter((b): b is BlogHeading => b.type === "h2");

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <JsonLd data={articleJsonLd} />
      <div>
        <Navbar />
        <div className="mx-auto w-full max-w-6xl px-6 py-12 sm:py-20 xl:grid xl:grid-cols-[1fr_160px] xl:gap-12 items-start">
          <main className="mx-auto w-full max-w-3xl">
          {/* Back link & Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-mono text-[#66666E]">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 hover:text-[#121214] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Blog</span>
            </Link>
            <span aria-hidden="true" className="text-[#B9B9B4]">/</span>
            <span className="uppercase tracking-wider text-[11px]">{post.tag}</span>
          </nav>

          {/* Article Header */}
          <header className="mt-8 border-b border-[#EFEFEA] pb-8">
            <h1 className="text-3xl sm:text-5xl font-light tracking-tight text-[#121214] leading-[1.12] text-balance">
              {post.title}
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[#66666E] leading-relaxed">
              {post.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-mono text-[#8C8C94]">
              <div className="flex items-center gap-1.5 text-[#121214]">
                <User className="h-3.5 w-3.5 text-[#66666E]" aria-hidden="true" />
                <span>{post.author.name}</span>
                <span className="text-[#8C8C94]">· {post.author.role}</span>
              </div>
              <span aria-hidden="true">·</span>
              <time dateTime={post.date}>{formattedDate}</time>
              <span aria-hidden="true">·</span>
              <div className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#66666E]" aria-hidden="true" />
                <span>{post.readingMinutes} min read</span>
              </div>
            </div>
          </header>

          {/* Placement 1: Top Ad below title and metadata (Leaderboard / Mobile Banner) */}
          <ResponsiveLeaderboardPair className="my-8" />

          {/* Table of Contents */}
          {h2Headings.length >= 3 && (
            <nav aria-label="Table of contents" className="my-8 border border-[#EFEFEA] bg-white p-5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#66666E]">
                <List className="h-3.5 w-3.5 text-[#8C8C94]" aria-hidden="true" />
                <span>Table of Contents</span>
              </div>
              <ol className="mt-3 space-y-2 text-xs">
                {h2Headings.map((h, i) => (
                  <li key={h.id}>
                    <a
                      href={`#${h.id}`}
                      className="text-[#3B3B40] hover:text-violet-700 hover:underline underline-offset-2 transition-colors flex items-baseline gap-2"
                    >
                      <span className="font-mono text-[10px] text-[#8C8C94] shrink-0">{i + 1}.</span>
                      <span className="leading-snug">{h.text}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {/* Article Content Blocks */}
          <article className="mt-10 space-y-7 text-[#27272A] leading-relaxed">
            {post.blocks.map((block, idx) => {
              // Placements:
              // idx === 2: after ~3rd paragraph/content block -> 300x250 rectangle
              // idx === 5: after ~6th paragraph/content block -> 468x60 compact banner (320x50 on mobile)
              // idx === 8: after ~9th paragraph/content block on longer articles -> 300x250 rectangle
              let inArticleAd: React.ReactNode = null;
              if (idx === 2) {
                inArticleAd = <NativeAd key={`rect-1-${idx}`} slotType="rectangle" className="my-8" />;
              } else if (idx === 5) {
                inArticleAd = <ResponsiveCompactPair key={`compact-1-${idx}`} className="my-8" />;
              } else if (idx === 8 && post.blocks.length > 10) {
                inArticleAd = <NativeAd key={`rect-2-${idx}`} slotType="rectangle" className="my-8" />;
              }

              if (block.type === "p") {
                return (
                  <React.Fragment key={idx}>
                    <p className="text-sm sm:text-base leading-relaxed text-[#3B3B40]">
                      {block.text}
                      {block.link && (
                        <Link
                          href={block.link.href}
                          className="font-medium text-violet-700 hover:text-violet-900 underline underline-offset-2 ml-1 inline-block"
                        >
                          {block.link.label}
                        </Link>
                      )}
                    </p>
                    {inArticleAd}
                  </React.Fragment>
                );
              }
              if (block.type === "h2") {
                return (
                  <h2
                    key={idx}
                    id={block.id}
                    className="pt-8 text-xl sm:text-2xl font-light tracking-tight text-[#121214] border-t border-[#EFEFEA] scroll-mt-20"
                  >
                    {block.text}
                  </h2>
                );
              }
              if (block.type === "h3") {
                return (
                  <h3
                    key={idx}
                    id={block.id}
                    className="pt-4 text-lg font-medium text-[#121214] scroll-mt-20"
                  >
                    {block.text}
                  </h3>
                );
              }
              if (block.type === "ul" || block.type === "ol") {
                const isOrdered = block.type === "ol";
                return (
                  <ul key={idx} className="space-y-3 pl-1 text-sm sm:text-base text-[#3B3B40]">
                    {block.items.map((item, iIdx) => (
                      <li key={iIdx} className="flex items-start gap-2.5">
                        {isOrdered ? (
                          <span
                            aria-hidden="true"
                            className="font-mono text-xs text-[#8C8C94] mt-0.5 shrink-0 w-4 font-semibold"
                          >
                            {iIdx + 1}.
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 opacity-80"
                          />
                        )}
                        <span className="min-w-0">
                          {item.strong && (
                            <strong className="font-semibold text-[#121214] mr-1">
                              {item.strong}
                            </strong>
                          )}
                          {item.text}
                          {item.link && (
                            <Link
                              href={item.link.href}
                              className="font-medium text-violet-700 hover:text-violet-900 underline underline-offset-2 ml-1"
                            >
                              {item.link.label}
                            </Link>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                );
              }
              if (block.type === "table") {
                return (
                  <div key={idx} className="my-6 overflow-x-auto border border-[#EFEFEA] bg-white">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-[#F6F6F4] border-b border-[#EFEFEA] text-[#121214]">
                        <tr>
                          {block.headers.map((h, hIdx) => (
                            <th key={hIdx} className="p-3 uppercase tracking-wider font-semibold">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEFEA]">
                        {block.rows.map((r, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#FAFAFA]">
                            {r.map((c, cIdx) => (
                              <td
                                key={cIdx}
                                className={`p-3 text-[#3B3B40] ${
                                  cIdx === 0 ? "font-semibold text-[#121214]" : ""
                                }`}
                              >
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              if (block.type === "callout") {
                return (
                  <div
                    key={idx}
                    className="my-6 border border-[#EFEFEA] bg-gradient-to-r from-violet-50/50 via-white to-pink-50/30 p-5 space-y-2"
                  >
                    <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#121214]">
                      {block.title}
                    </div>
                    <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed">{block.text}</p>
                    {block.link && (
                      <div className="pt-2">
                        <Link
                          href={block.link.href}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900 underline underline-offset-2"
                        >
                          <span>{block.link.label}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            })}
          </article>

          {/* Visible FAQ Section matching FAQPage Schema */}
          {post.faq && post.faq.length > 0 && (
            <section className="mt-14 border-t border-[#EFEFEA] pt-10" id="faq">
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
                Questions & Answers
              </span>
              <h2 className="mt-2 text-xl font-light text-[#121214]">
                Frequently Asked Questions
              </h2>
              <div className="mt-6 space-y-4">
                {post.faq.map((item, fIdx) => (
                  <div key={fIdx} className="border border-[#EFEFEA] bg-white p-5 space-y-2">
                    <h3 className="text-sm sm:text-base font-medium text-[#121214]">
                      {item.question}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#3B3B40] leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Ad before related content / analyzers */}
          <ResponsiveCompactPair className="my-10" />

          {/* Related Analyzers */}
          {post.relatedAnalyzers && post.relatedAnalyzers.length > 0 && (
            <section className="mt-14 border-t border-[#EFEFEA] pt-10">
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
                Auditing Tools
              </span>
              <h2 className="mt-2 text-xl font-light text-[#121214]">
                Related Analyzers on Rankly
              </h2>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {post.relatedAnalyzers.map((tool) => (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className="group border border-[#EFEFEA] bg-white p-4 hover:border-[#D4D4D0] transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-[#121214] group-hover:text-violet-700">
                      <span>{tool.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <p className="mt-1.5 text-xs text-[#66666E] leading-relaxed">
                      {tool.description}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Related Resources */}
          {post.relatedResources && post.relatedResources.length > 0 && (
            <section className="mt-10 border-t border-[#EFEFEA] pt-8">
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
                Further Reading
              </span>
              <h2 className="mt-2 text-xl font-light text-[#121214]">
                Related Guides & Resources
              </h2>
              <ul className="mt-4 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]">
                {post.relatedResources.map((res, rIdx) => (
                  <li key={rIdx}>
                    <Link
                      href={res.href}
                      className="group flex items-center justify-between gap-3 py-3 hover:bg-white px-2 -mx-2 transition-colors"
                    >
                      <span className="text-xs font-medium text-[#121214] group-hover:text-violet-700">
                        {res.label}
                      </span>
                      <span className="font-mono text-[10px] text-[#8C8C94] shrink-0 flex items-center gap-1">
                        <span>{res.source}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Final Analyze Callout */}
          <section className="mt-12 border border-[#EFEFEA] bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-base font-medium text-[#121214]">
                Analyze your website with <SpectralEnding>Rankly.</SpectralEnding>
              </h3>
              <p className="text-xs text-[#66666E] leading-relaxed">
                Run an instant audit for technical SEO, question-answer readiness, and generative AI discoverability.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 bg-[#121214] px-6 py-3 min-h-[44px] text-xs font-medium text-white hover:bg-black transition-colors shrink-0"
            >
              <span>Analyze website</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </section>

          {/* Bottom Ad before footer */}
          <ResponsiveLeaderboardPair className="my-10" />
        </main>

        {/* Desktop 160x600 dedicated side rail */}
        <aside className="hidden xl:flex flex-col items-center sticky top-24 pt-12" aria-label="Sidebar advertisement">
          <BannerAd slotType="large-vertical" />
        </aside>
      </div>
    </div>
    <Footer />
    </div>
  );
}
