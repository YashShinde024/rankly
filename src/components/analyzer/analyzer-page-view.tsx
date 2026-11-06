"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Globe,
  HelpCircle,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Layers,
} from "lucide-react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResponsiveLeaderboardPair, ResponsiveCompactPair } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";
import {
  ANALYZER_PAGES,
  type AnalyzerPageSlug,
  getAnalyzerPage,
  RANKLY_SITE_URL,
} from "@/content/analyzer-pages";

interface AnalyzerPageViewProps {
  slug: AnalyzerPageSlug;
  /**
   * Per-request CSP nonce (issued by src/proxy.ts, read in the enclosing
   * server page via headers()). Required on every inline script — including
   * non-executing JSON-LD data blocks — under the nonce-based CSP.
   */
  nonce?: string;
}

const RESEARCH_LINKS: Record<AnalyzerPageSlug, Array<{ href: string; title: string; description: string }>> = {
  "seo-analyzer": [
    {
      href: "/blog/technical-seo-audit-guide",
      title: "Technical SEO Audit: A Practical Framework",
      description: "A deeper framework for crawlability, canonicalization, metadata, sitemaps, headings, and technical visibility.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "See where technical SEO fits into the broader modern visibility stack.",
    },
  ],
  "seo-audit": [
    {
      href: "/blog/technical-seo-audit-guide",
      title: "Technical SEO Audit: A Practical Framework",
      description: "A deeper framework for diagnosing and prioritizing technical search visibility problems.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "A cross-pillar view of how search, answers, and generative discovery reinforce each other.",
    },
  ],
  "aeo-analyzer": [
    {
      href: "/blog/what-is-answer-engine-optimization-aeo-guide",
      title: "What Is Answer Engine Optimization (AEO)?",
      description: "A detailed guide to answer-ready content, extraction, and question-to-answer structure.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "Understand how answer readiness complements traditional technical SEO.",
    },
  ],
  "aeo-audit": [
    {
      href: "/blog/what-is-answer-engine-optimization-aeo-guide",
      title: "What Is Answer Engine Optimization (AEO)?",
      description: "A detailed guide to building content that is easier to extract and understand.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "Compare the three visibility layers and how they should be implemented together.",
    },
  ],
  "geo-analyzer": [
    {
      href: "/blog/generative-engine-optimization-geo-guide",
      title: "Generative Engine Optimization (GEO)",
      description: "A technical guide to entities, context, attribution, and generative visibility.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "See how entity clarity fits into the broader visibility architecture.",
    },
  ],
  "geo-audit": [
    {
      href: "/blog/generative-engine-optimization-geo-guide",
      title: "Generative Engine Optimization (GEO)",
      description: "Explore entity disambiguation, attribution, structured context, and factual consistency.",
    },
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "A practical framework for coordinating SEO, AEO, and GEO work.",
    },
  ],
  "website-analyzer": [
    {
      href: "/blog/seo-vs-aeo-vs-geo-modern-website-visibility",
      title: "SEO vs AEO vs GEO: How the Three Layers Work Together",
      description: "The broadest editorial guide for understanding Rankly's three-pillar model.",
    },
    {
      href: "/blog/why-we-built-rankly",
      title: "Why We Built Rankly",
      description: "The product philosophy behind evidence-first website visibility intelligence.",
    },
  ],
  "ai-visibility": [
    {
      href: "/blog/generative-engine-optimization-geo-guide",
      title: "Generative Engine Optimization (GEO)",
      description: "Understand the entity and attribution foundations behind generative visibility.",
    },
    {
      href: "/blog/what-is-answer-engine-optimization-aeo-guide",
      title: "What Is Answer Engine Optimization (AEO)?",
      description: "Learn how answer readiness complements broader AI visibility work.",
    },
  ],
};

export function AnalyzerPageView({ slug, nonce }: AnalyzerPageViewProps) {
  const page = getAnalyzerPage(slug);
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanUrl = url.trim();
    if (!cleanUrl) {
      setError("Enter a valid public website URL.");
      return;
    }
    if (!cleanUrl.includes(".") || cleanUrl.length < 4) {
      setError("That doesn't look like a valid website URL.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      sessionStorage.setItem("rankly_prefill_url", cleanUrl);
    } catch {}
    router.push(`/?url=${encodeURIComponent(cleanUrl)}#analyze`);
  };

  const pageUrl = `${RANKLY_SITE_URL}/${page.slug}`;
  const webAppSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}/#webpage`,
        name: page.h1,
        url: pageUrl,
        description: page.description,
        isPartOf: { "@id": `${RANKLY_SITE_URL}/#website` },
        about: { "@id": `${RANKLY_SITE_URL}/#organization` },
        mainEntity: { "@id": `${RANKLY_SITE_URL}/#app` },
      },
    ],
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: RANKLY_SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: page.eyebrow.replace("Rankly / ", "").toUpperCase(),
        item: `${RANKLY_SITE_URL}/${page.slug}`,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between selection:bg-violet-100 selection:text-violet-900">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppSchema) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div>
        <Navbar />

        {/* HERO SECTION */}
        <header className="relative pt-16 sm:pt-24 pb-16 sm:pb-20 border-b border-[#EFEFEA] overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[480px]"
            style={{
              background:
                "radial-gradient(550px 280px at 15% 0%, rgba(139,92,246,0.06), transparent 70%), radial-gradient(650px 300px at 85% 10%, rgba(59,130,246,0.05), transparent 70%)",
            }}
          />

          <div className="relative mx-auto max-w-5xl px-5 sm:px-6">
            <div className="max-w-3xl">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                {page.eyebrow}
              </span>

              <h1 className="mt-4 text-3xl sm:text-5xl lg:text-6xl font-light tracking-tight text-[#121214] leading-[1.12]">
                <SpectralEnding>{page.h1}</SpectralEnding>
              </h1>

              <p className="mt-6 text-sm sm:text-base text-[#66666E] leading-relaxed max-w-2xl">
                {page.intro}
              </p>

              {/* COMMAND BAR CTA */}
              <div className="mt-8 max-w-xl">
                <form onSubmit={handleSubmit} className="command-bar shadow-sm">
                  <label htmlFor="analyzer-url-input" className="sr-only">
                    Website URL to analyze
                  </label>
                  <div className="flex items-center gap-2.5 px-4 py-3 flex-1 min-w-0 min-h-[52px]">
                    <Globe className="h-4 w-4 text-[#9E9EA4] shrink-0" aria-hidden="true" />
                    <input
                      id="analyzer-url-input"
                      type="text"
                      inputMode="url"
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="yourwebsite.com"
                      className="w-full min-w-0 bg-transparent text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-hidden"
                      disabled={submitting}
                      autoComplete="url"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    aria-label={submitting ? "Checking website" : page.ctaLabel}
                    className="command-submit group inline-flex items-center justify-center gap-2 bg-[#121214] px-6 py-3.5 min-h-[52px] text-xs font-medium text-white hover:bg-black active:bg-black transition-all shrink-0 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <span
                          className="h-2 w-2 rounded-full bg-gradient-to-r from-blue-400 via-violet-400 to-pink-400 animate-pulse shrink-0"
                          aria-hidden="true"
                        />
                        <span>Checking…</span>
                      </>
                    ) : (
                      <>
                        <span>{page.ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </button>
                </form>

                {error && (
                  <p role="alert" className="mt-2 text-xs text-rose-700 font-mono">
                    {error}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#8C8C94]">
                  <span>No signup required</span>
                  <span aria-hidden="true">·</span>
                  <span>Public signals only</span>
                  <span aria-hidden="true">·</span>
                  <span>Free first audit</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24 space-y-20">
          {/* DEFINITION SECTION (AEO Question-to-Answer structure) */}
          <section aria-labelledby="definition-heading" className="grid gap-6 md:grid-cols-[240px_1fr] items-start border-b border-[#EFEFEA] pb-16">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">01 / Definition</span>
              <h2 id="definition-heading" className="mt-2 text-xl sm:text-2xl font-light text-[#121214] tracking-tight">
                {page.definition.heading}
              </h2>
            </div>
            <div className="text-sm sm:text-base text-[#3B3B40] leading-relaxed max-w-2xl space-y-4">
              <p className="font-normal text-[#121214] bg-[#F4F4F0]/60 p-4 border-l-2 border-[#121214]">
                {page.definition.body}
              </p>
              {page.definition.expanded && (
                <p className="text-[#66666E]">
                  {page.definition.expanded}
                </p>
              )}
            </div>
          </section>

          {/* Primary responsive banner: 728x90 desktop / 320x50 mobile after intro & submission area */}
          <ResponsiveLeaderboardPair className="py-2" />

          {/* WHAT RANKLY CHECKS */}
          <section aria-labelledby="checks-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">02 / Diagnostic Scope</span>
              <h2 id="checks-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                {page.checksHeading}
              </h2>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {page.checks.map((check, idx) => (
                <div
                  key={check.title}
                  className="border border-[#EFEFEA] bg-white p-6 space-y-2.5 hover:border-[#D4D4D0] transition-colors flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-[10px] text-[#B9B9B4] block">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h3 className="mt-1 text-base font-medium text-[#121214]">{check.title}</h3>
                    <p className="mt-2 text-xs sm:text-sm text-[#66666E] leading-relaxed">{check.description}</p>
                  </div>
                  {check.detail && (
                    <p className="pt-2 border-t border-[#F5F5F0] font-mono text-[11px] text-[#8C8C94] leading-normal">
                      {check.detail}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 2. Responsive 468x60 compact banner after introductory / explanatory content */}
          <ResponsiveCompactPair className="py-2" />

          {/* 3. 300x250 rectangle between long educational sections */}
          <NativeAd slotType="rectangle" className="my-10" />

          {/* METHODOLOGY & DISTINCTIONS (If present) */}
          {page.methodology && page.methodology.length > 0 && (
            <section aria-labelledby="methodology-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
              <div>
                <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">03 / Methodological Framework</span>
                <h2 id="methodology-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                  {page.methodologyHeading || "How this fits into modern website visibility"}
                </h2>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                {page.methodology.map((m, idx) => (
                  <div key={idx} className="border border-[#EFEFEA] bg-white p-6 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-violet-700 shrink-0" />
                      <h3 className="text-sm font-medium text-[#121214]">{m.title}</h3>
                    </div>
                    <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed">{m.description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* COMMON MISTAKES & HOW TO FIX THEM (If present) */}
          {page.commonMistakes && page.commonMistakes.length > 0 && (
            <section aria-labelledby="mistakes-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
              <div>
                <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">04 / Pitfalls & Corrections</span>
                <h2 id="mistakes-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                  {page.commonMistakesHeading || "Common mistakes and how to fix them"}
                </h2>
              </div>

              <div className="space-y-4">
                {page.commonMistakes.map((item, idx) => (
                  <div
                    key={idx}
                    className="border border-[#EFEFEA] bg-white p-5 sm:p-6 grid gap-4 md:grid-cols-2 items-start"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-amber-700 font-semibold block">
                          Common Mistake
                        </span>
                        <p className="mt-1 text-xs sm:text-sm text-[#121214] font-medium leading-relaxed">
                          {item.mistake}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 border-t md:border-t-0 md:border-l border-[#EFEFEA] pt-3 md:pt-0 md:pl-6">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-700 font-semibold block">
                          Recommended Fix
                        </span>
                        <p className="mt-1 text-xs sm:text-sm text-[#66666E] leading-relaxed">
                          {item.fix}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SCORING & BOUNDARIES */}
          <section aria-labelledby="scoring-heading" className="grid gap-8 lg:grid-cols-2 border-b border-[#EFEFEA] pb-16">
            {/* Score model */}
            <div className="border border-[#EFEFEA] bg-white p-7 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">Scoring Architecture</span>
              </div>
              <h2 id="scoring-heading" className="text-xl font-light text-[#121214] tracking-tight">
                {page.scoreHeading}
              </h2>
              <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed">
                {page.scoreBody}
              </p>
            </div>

            {/* Boundaries & Limits */}
            <div className="border border-dashed border-[#D4D4D0] bg-[#FCFCFB] p-7 space-y-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#8C8C94]" />
                <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">Honest Boundaries</span>
              </div>
              <h2 className="text-xl font-light text-[#121214] tracking-tight">
                {page.limitsHeading}
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm text-[#66666E]">
                {page.limits.map((limit) => (
                  <li key={limit} className="flex items-start gap-2.5">
                    <span className="text-[#8C8C94] font-mono text-xs shrink-0 mt-0.5">—</span>
                    <span>{limit}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* HOW TO RUN AN ANALYSIS / AUDIT */}
          <section aria-labelledby="steps-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">05 / Recommended Workflow</span>
              <h2 id="steps-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                {page.stepsHeading}
              </h2>
            </div>

            <ol className="grid gap-6 md:grid-cols-3">
              {page.steps.map((step, idx) => (
                <li key={step} className="border border-[#EFEFEA] bg-white p-6 space-y-2">
                  <span className="font-mono text-xs text-violet-700 font-semibold block">
                    STEP {idx + 1}
                  </span>
                  <p className="text-xs sm:text-sm text-[#3B3B40] leading-relaxed">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* CURATED GUIDES & RESOURCES */}
          {page.resources.length > 0 && (
            <section aria-labelledby="resources-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
              <div>
                <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">06 / Practical Reference</span>
                <h2 id="resources-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                  Relevant guides and checklists
                </h2>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                {page.resources.map((res) => (
                  <Link
                    key={res.href}
                    href={res.href}
                    className="group border border-[#EFEFEA] bg-white p-5 space-y-2 hover:border-[#B9B9B4] transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700 block mb-1">
                        Resource
                      </span>
                      <h3 className="text-sm font-medium text-[#121214] group-hover:underline underline-offset-2">
                        {res.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#66666E] leading-relaxed">{res.description}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#121214] pt-3">
                      <span>Read guide</span>
                      <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* CONTEXTUAL EDITORIAL RESEARCH */}
          <section aria-labelledby="research-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">
                07 / Editorial Research
              </span>
              <h2 id="research-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                Read the research behind this topic
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {RESEARCH_LINKS[slug].map((article) => (
                <Link
                  key={article.href}
                  href={article.href}
                  className="group border border-[#EFEFEA] bg-white p-5 space-y-2 hover:border-[#B9B9B4] transition-colors"
                >
                  <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700 block">
                    Rankly research
                  </span>
                  <h3 className="text-sm sm:text-base font-medium text-[#121214] group-hover:underline underline-offset-2 leading-snug">
                    {article.title}
                  </h3>
                  <p className="text-xs text-[#66666E] leading-relaxed">
                    {article.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* SIBLING TOPICAL CLUSTER */}
          <section aria-labelledby="cluster-heading" className="space-y-8 border-b border-[#EFEFEA] pb-16">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">08 / Topic Graph</span>
              <h2 id="cluster-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                Explore related visibility analyzers
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {page.relatedSlugs.map((relSlug) => {
                const relPage = ANALYZER_PAGES[relSlug];
                if (!relPage) return null;
                return (
                  <Link
                    key={relSlug}
                    href={`/${relSlug}`}
                    className="group border border-[#EFEFEA] bg-white p-5 space-y-2 hover:border-[#B9B9B4] transition-colors"
                  >
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">
                      {relPage.eyebrow.replace("Rankly / ", "")}
                    </span>
                    <h3 className="text-sm font-medium text-[#121214] group-hover:underline underline-offset-2 line-clamp-1">
                      {relPage.metaTitle.split("—")[0].trim()}
                    </h3>
                    <p className="text-xs text-[#66666E] line-clamp-2 leading-relaxed">
                      {relPage.description}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* FREQUENTLY ASKED QUESTIONS */}
          <NativeAd slotType="rectangle" className="my-10" />

          <section aria-labelledby="faq-heading" className="space-y-8">
            <div>
              <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-widest block">09 / Questions & Clarifications</span>
              <h2 id="faq-heading" className="mt-2 text-2xl sm:text-3xl font-light text-[#121214] tracking-tight">
                Frequently asked questions
              </h2>
            </div>

            <div className="border border-[#EFEFEA] bg-white divide-y divide-[#EFEFEA]">
              {page.faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left cursor-pointer hover:bg-[#FCFCFB] transition-colors"
                    >
                      <span className="text-sm font-medium text-[#121214]">{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#8C8C94] shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      className={`px-6 pb-5 pt-1 text-xs sm:text-sm text-[#66666E] leading-relaxed border-t border-[#F5F5F0] bg-[#FAFAF8] ${
                        isOpen ? "block" : "hidden"
                      }`}
                    >
                      <p>{faq.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. 728x90 leaderboard before the final informational section */}
          <ResponsiveLeaderboardPair className="my-10" />

          {/* FINAL CALL TO ACTION */}
          <section className="border border-[#EFEFEA] bg-white p-8 sm:p-12 text-center space-y-6">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E] block">
              Start analysis
            </span>
            <h2 className="text-2xl sm:text-4xl font-light tracking-tight text-[#121214] max-w-xl mx-auto">
              Analyze your website for{" "}
              <SpectralEnding>Search, Answers, and AI.</SpectralEnding>
            </h2>
            <p className="text-xs sm:text-sm text-[#66666E] max-w-md mx-auto leading-relaxed">
              No account required. Instant public report with deterministic scores and actionable priorities.
            </p>
            <div className="pt-2 flex justify-center">
              <Link
                href="/#analyze"
                className="inline-flex items-center gap-2 bg-[#121214] text-white px-7 py-3.5 text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Run website audit</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
}
