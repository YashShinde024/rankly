import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { FileText, ArrowRight } from "lucide-react";
import { BLOG_POSTS } from "@/content/blog";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { BannerAd, ResponsiveLeaderboardPair, ResponsiveCompactPair } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";

export const metadata: Metadata = {
  title: "Editorial Blog — Search, Answers & AI Visibility",
  description:
    "Practical writing on SEO, AEO, GEO, and website visibility in the AI search era — from the team behind Rankly.",
  alternates: { canonical: "/blog" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: "https://rankly.nyxen.in/blog",
    siteName: "Rankly",
    title: "Editorial Blog — Search, Answers & AI Visibility | Rankly",
    description:
      "Practical writing on SEO, AEO, GEO, and website visibility in the AI search era — from the team behind Rankly.",
    images: [
      {
        url: "/branding/og-image.png",
        width: 1200,
        height: 630,
        alt: "Rankly Editorial Blog — Search, Answers and AI Visibility",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Editorial Blog — Search, Answers & AI Visibility | Rankly",
    description:
      "Practical writing on SEO, AEO, GEO, and website visibility in the AI search era.",
    images: ["/branding/og-image.png"],
  },
};

export default function BlogPage() {
  const blogJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": "https://rankly.nyxen.in/blog#webpage",
        name: "Rankly Editorial Blog",
        url: "https://rankly.nyxen.in/blog",
        description:
          "Practical writing on search engines, answer engines, generative AI, and website visibility.",
        isPartOf: { "@id": "https://rankly.nyxen.in/#website" },
        about: { "@id": "https://rankly.nyxen.in/#organization" },
      },
      {
        "@type": "ItemList",
        "@id": "https://rankly.nyxen.in/blog#articles",
        name: "Rankly Editorial Articles",
        numberOfItems: BLOG_POSTS.length,
        itemListElement: BLOG_POSTS.map((post, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: post.title,
          url: `https://rankly.nyxen.in/blog/${post.slug}`,
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <JsonLd data={blogJsonLd} />
      <div>
        <Navbar />
        <main className="mx-auto w-full max-w-4xl px-6 py-16 sm:py-24">
          <header>
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">Blog</span>
            <h1 className="mt-3 text-3xl sm:text-5xl font-light tracking-tight leading-[1.1]">
              Ideas for the{" "}
              <SpectralEnding>new web.</SpectralEnding>
            </h1>
            <p className="mt-5 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              Practical thinking on search engines, answer engines, generative AI, and
              what it takes for a website to be understood by all three.
            </p>
          </header>

          {/* Mobile banner after introductory section */}
          <BannerAd slotType="mobile-banner" mobileOnly className="my-6" />

          {/* 1. 728x90 leaderboard after page introduction on desktop */}
          <BannerAd slotType="desktop-leaderboard" className="my-6" />

          {BLOG_POSTS.length > 0 ? (
            <div className="mt-10 lg:grid lg:grid-cols-[1fr_180px] lg:gap-10 items-start">
              <ul className="border-t border-[#EFEFEA] divide-y divide-[#EFEFEA]">
                {BLOG_POSTS.map((post, idx) => (
                  <React.Fragment key={post.slug}>
                    <li>
                      <Link
                        href={`/blog/${post.slug}`}
                        className="group flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-8 py-7"
                      >
                        <time
                          dateTime={post.date}
                          className="font-mono text-[11px] text-[#8C8C94] shrink-0 sm:w-28"
                        >
                          {new Date(post.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </time>
                        <span className="min-w-0">
                          <div className="flex items-center gap-2 mt-1 mb-1">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] border border-[#EFEFEA] bg-white px-1.5 py-0.5">
                              {post.tag}
                            </span>
                            <span className="font-mono text-[10px] text-[#8C8C94]">
                              {post.readingMinutes} min read
                            </span>
                          </div>
                          <span className="block text-base font-medium text-[#121214] group-hover:underline underline-offset-4 decoration-[#D4D4D0]">
                            {post.title}
                          </span>
                          <span className="mt-1 block text-xs text-[#66666E] leading-relaxed max-w-xl">
                            {post.description}
                          </span>
                          <span className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-violet-700">
                            Read
                            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </span>
                        </span>
                      </Link>
                    </li>
                    {/* Mobile 300x250 rectangle between content items */}
                    {idx === 1 && (
                      <li className="block md:hidden py-4 list-none">
                        <NativeAd slotType="rectangle" className="my-2" />
                      </li>
                    )}
                    {/* 4. 468x60 compact banner between major article groups */}
                    {idx === 2 && (
                      <li className="py-4 list-none">
                        <ResponsiveCompactPair className="my-2" />
                      </li>
                    )}
                  </React.Fragment>
                ))}
              </ul>

              {/* Desktop 160x600 skyscraper side rail on large screens */}
              <aside className="hidden lg:flex flex-col items-center sticky top-24 pt-4" aria-label="Sidebar advertisements">
                <BannerAd slotType="large-vertical" />
              </aside>
            </div>
          ) : (
            <div className="mt-14 border border-dashed border-[#D4D4D0] bg-white p-12 text-center space-y-4 max-w-lg mx-auto">
              <FileText className="h-7 w-7 text-[#C9C9C4] mx-auto" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="text-base font-medium">
                  <span className="spectral-text-static">First article coming soon.</span>
                </h2>
                <p className="text-xs text-[#66666E] leading-relaxed">
                  We&apos;re writing about SEO, AEO, and GEO for the AI search era. In the
                  meantime, the methodology lives in{" "}
                  <Link href="/how-it-works" className="underline underline-offset-2 hover:text-[#121214]">
                    How it works
                  </Link>
                  .
                </p>
              </div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Analyze your website</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Lower content leaderboard banner */}
          <ResponsiveLeaderboardPair className="mt-14" />
        </main>
      </div>
      <Footer />
    </div>
  );
}
