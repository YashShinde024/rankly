import React from "react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { Reveal } from "@/components/ui/reveal";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { SpectralFlowLine } from "@/components/ui/motion-primitives";
import { SampleReportPreview } from "@/components/report-preview/sample-report-preview";
import Link from "next/link";
import { ArrowRight, Globe, Search, MessageSquare, Bot, Check } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How Rankly Works — SEO, AEO & GEO Analysis Pipeline",
  description:
    "See exactly how Rankly fetches, inspects, scores, and interprets your website across search, answer engine, and generative AI signals — deterministic checks first, AI interpretation second.",
  alternates: { canonical: "/how-it-works" },
};

/* ──────────────────────────────────────────────────────────────── */

function SectionShell({
  num,
  title,
  children,
  last = false,
}: {
  num: string;
  title: React.ReactNode;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <section className={`py-16 sm:py-24 ${last ? "" : "border-b border-[#EFEFEA]"}`}>
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="flex items-baseline gap-4">
            <span className="font-mono text-xs text-[#B9B9B4]">{num}</span>
            <h2 className="text-2xl sm:text-4xl font-light tracking-tight leading-[1.15]">{title}</h2>
          </div>
        </Reveal>
        <div className="mt-10 sm:mt-14">{children}</div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────── */

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        {/* ─── HERO ─── */}
        <header className="border-b border-[#EFEFEA] py-14 sm:py-28">
          <div className="mx-auto max-w-6xl px-6">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              How it works
            </span>
            <h1 className="mt-4 text-4xl sm:text-6xl font-light tracking-tight text-balance leading-[1.08] max-w-3xl">
              Understand your website&apos;s visibility,{" "}
              <SpectralEnding>one signal at a time.</SpectralEnding>
            </h1>
            <p className="mt-6 max-w-2xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              Rankly analyzes how your website performs across traditional search, answer
              engines, and the emerging generative web — then turns every finding into a
              prioritized, evidence-backed action.
            </p>
          </div>
        </header>

        <main>
          {/* ─── 01 — ADD YOUR WEBSITE ─── */}
          <SectionShell
            num="01"
            title={
              <>
                Add your <SpectralEnding>website.</SpectralEnding>
              </>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <Reveal>
                <div className="space-y-4 text-sm text-[#66666E] leading-relaxed max-w-md">
                  <p>
                    Enter your website. Rankly begins with the public signals your site already
                    exposes to the web — no scripts installed, no accounts on your end, nothing
                    to configure.
                  </p>
                  <ul className="space-y-2 pt-2">
                    {[
                      "Works with bare domains or full https:// URLs",
                      "Read-only fetches of public pages, robots.txt & sitemaps",
                      "No credentials, no injected code, no tracking of your users",
                    ].map((t) => (
                      <li key={t} className="flex items-start gap-2 text-xs">
                        <Check className="h-3.5 w-3.5 mt-px shrink-0 text-[#121214]" strokeWidth={2.5} />
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>

              {/* URL input visualization */}
              <Reveal delay={0.08}>
                <div className="border border-[#EFEFEA] bg-white p-6 sm:p-8 shadow-[0_1px_2px_rgba(18,18,20,0.03)]">
                  <span aria-hidden="true" className="block w-8 h-[2px] spectrum-line mb-6" />
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block mb-2">
                    Website address
                  </span>
                  <div className="field-frame">
                    <div className="flex items-center px-4 py-3.5 gap-3 bg-white">
                      <Globe className="h-[18px] w-[18px] text-[#8C8C94] shrink-0" aria-hidden="true" />
                      <span className="font-mono text-base text-[#121214]">yash.in</span>
                      <Check className="h-[18px] w-[18px] text-emerald-700 ml-auto shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-emerald-700">yash.in — ready to analyze</p>
                </div>
              </Reveal>
            </div>
          </SectionShell>

          {/* ─── 02 — UNDERSTAND THE WEBSITE ─── */}
          <SectionShell
            num="02"
            title={
              <>
                Rankly reads your site the way{" "}
                <SpectralEnding>systems do.</SpectralEnding>
              </>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              {/* Flow: Website → Structure → Content → Visibility Signals */}
              <Reveal>
                <div className="flex flex-col items-start gap-0 max-w-xs">
                  {["Website", "Structure", "Content", "Visibility signals"].map((node, i) => (
                    <React.Fragment key={node}>
                      {i > 0 && <SpectralFlowLine vertical className="ml-[7px] h-10" />}
                      <span className="flex items-center gap-3 py-1">
                        <span className="h-[15px] w-[15px] border border-[#121214] bg-white shrink-0" />
                        <span className="font-mono text-xs uppercase tracking-wider text-[#121214]">
                          {node}
                        </span>
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              </Reveal>

              <Reveal delay={0.08}>
                <div className="space-y-5 text-sm text-[#66666E] leading-relaxed max-w-md">
                  <p>
                    Rankly fetches the public document, parses its structure — titles, headings,
                    canonical tags, robots directives, sitemaps, schema — and classifies what
                    kind of site it is before scoring anything.
                  </p>
                  <p>
                    <strong className="font-medium text-[#121214]">
                      Rankly never uses AI to calculate scores or invent issues.
                    </strong>{" "}
                    Deterministic parsers check actual HTTP headers and HTML markup against
                    explicit rules. AI enters later — only to explain and prioritize the verified
                    findings.
                  </p>
                </div>
              </Reveal>
            </div>
          </SectionShell>

          {/* ─── 03 — THREE DISCOVERY SYSTEMS ─── */}
          <SectionShell
            num="03"
            title={
              <>
                Analyzed across three{" "}
                <SpectralEnding>discovery systems.</SpectralEnding>
              </>
            }
          >
            {/* Connected system: SEARCH → ANSWER / GENERATIVE */}
            <Reveal>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-y-8 md:gap-6 items-stretch">
                {/* SEARCH */}
                <div className="border border-[#EFEFEA] bg-white p-6 flex flex-col">
                  <div className="flex items-center gap-2.5 border-b border-[#121214] pb-3">
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider">
                      Search · SEO
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-[#66666E] leading-relaxed">
                    How discoverable you are in traditional results: technical health, metadata,
                    content structure, crawl signals.
                  </p>
                  <details className="group mt-4">
                    <summary className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] hover:text-[#121214] cursor-pointer select-none list-none">
                      What we check +
                    </summary>
                    <ul className="mt-2.5 space-y-1.5 text-[11px] text-[#66666E]">
                      <li>· HTTPS, TTFB latency, canonical tags</li>
                      <li>· robots.txt &amp; XML sitemap directives</li>
                      <li>· Title/meta length, heading hierarchy</li>
                      <li>· Image alt accessibility</li>
                    </ul>
                  </details>
                </div>

                {/* connector */}
                <div aria-hidden="true" className="hidden md:flex items-center">
                  <SpectralFlowLine className="w-full" />
                </div>
                <div aria-hidden="true" className="md:hidden">
                  <SpectralFlowLine className="h-8" />
                </div>

                {/* ANSWER */}
                <div className="border border-[#EFEFEA] bg-white p-6 flex flex-col">
                  <div className="flex items-center gap-2.5 border-b border-[#121214] pb-3">
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider">
                      Answer · AEO
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-[#66666E] leading-relaxed">
                    Whether systems can extract direct, quotable answers from your content —
                    clarity, question coverage, structure.
                  </p>
                  <details className="group mt-4">
                    <summary className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] hover:text-[#121214] cursor-pointer select-none list-none">
                      What we check +
                    </summary>
                    <ul className="mt-2.5 space-y-1.5 text-[11px] text-[#66666E]">
                      <li>· Question-shaped headings &amp; focused sections</li>
                      <li>· Content clarity and extractable phrasing</li>
                      <li>· Structured data that supports direct answers</li>
                    </ul>
                  </details>
                </div>
              </div>

              {/* GEO row — connected beneath */}
              <div aria-hidden="true" className="hidden md:block mt-6 mx-auto w-2/3">
                <SpectralFlowLine />
              </div>

              <Reveal delay={0.1}>
                <div className="mt-6 md:mx-auto md:max-w-2xl border border-[#EFEFEA] bg-white p-6">
                  <div className="flex items-center gap-2.5 border-b border-[#121214] pb-3">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider">
                      Generative · GEO
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-[#66666E] leading-relaxed">
                    How clearly AI systems can understand your entities, context, and
                    trustworthiness — the signals that decide when your site gets cited or
                    summarized.
                  </p>
                  <details className="group mt-4">
                    <summary className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] hover:text-[#121214] cursor-pointer select-none list-none">
                      What we check +
                    </summary>
                    <ul className="mt-2.5 space-y-1.5 text-[11px] text-[#66666E]">
                      <li>· JSON-LD structured data &amp; schema coverage</li>
                      <li>· Entity clarity in titles, headings &amp; copy</li>
                      <li>· Context signals that support summarization</li>
                    </ul>
                  </details>
                </div>
              </Reveal>
            </Reveal>

            <Reveal delay={0.05}>
              <p className="mt-10 max-w-2xl text-xs text-[#B9B9B4] leading-relaxed">
                Scores reflect what each system can actually verify on your page today — not
                predictions about any specific platform&apos;s internal ranking behavior.
              </p>
            </Reveal>
          </SectionShell>

          {/* ─── 04 — THE REPORT ─── */}
          <SectionShell
            num="04"
            title={
              <>
                Everything distilled into one{" "}
                <SpectralEnding>clear report.</SpectralEnding>
              </>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <Reveal className="lg:col-span-5">
                <ul className="space-y-4 text-sm text-[#66666E] leading-relaxed">
                  {[
                    ["Overall visibility", "One score with the evidence behind it."],
                    ["SEO · AEO · GEO signals", "Each pillar scored and compared side by side."],
                    ["Strengths & issues", "What's working, what's flagged — with severity."],
                    ["Recommendations", "Prioritized fixes, explained in plain language."],
                  ].map(([t, d]) => (
                    <li key={t} className="border-b border-[#EFEFEA] pb-4">
                      <span className="block text-[#121214] font-medium text-sm">{t}</span>
                      <span className="block text-xs mt-1">{d}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal delay={0.08} className="lg:col-span-7 min-w-0">
                <SampleReportPreview />
              </Reveal>
            </div>
          </SectionShell>

          {/* ─── 05 — KNOW WHAT TO IMPROVE ─── */}
          <section className="py-14 sm:py-28 border-t border-[#EFEFEA] bg-white">
            <div className="mx-auto max-w-6xl px-6 text-center">
              <Reveal>
                <h2 className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.12]">
                  See what matters{" "}
                  <SpectralEnding>next.</SpectralEnding>
                </h2>
                <p className="mt-5 max-w-xl mx-auto text-sm sm:text-base text-[#66666E] leading-relaxed">
                  Rankly helps you prioritize the areas that can actually improve your
                  website&apos;s visibility — starting with your first free report.
                </p>
                <Link
                  href="/"
                  className="group mt-8 inline-flex items-center gap-1.5 bg-[#121214] text-white px-6 py-3 min-h-[46px] text-xs font-medium hover:bg-black transition-colors"
                >
                  <span>Analyze your website</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </Reveal>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
}
