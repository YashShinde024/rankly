"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowRight, AlertCircle, ShieldCheck, HelpCircle } from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { Reveal } from "@/components/ui/reveal";
import { SpectralFlowLine } from "@/components/ui/motion-primitives";

/**
 * Landing narrative sections.
 * DiscoveryChanged → ReportExplorer (signature interactive section) →
 * Outcomes → Trust. All animation is transform/opacity, once-only or
 * interaction-driven; static under prefers-reduced-motion.
 */

/* ─────────────────── THE WEB CHANGED ─────────────────── */

const SURFACES = [
  {
    k: "SEARCH",
    sub: "Traditional discovery",
    text: "Crawlers, indexes, and ranking systems still decide whether you appear at all.",
  },
  {
    k: "ANSWERS",
    sub: "Direct information retrieval",
    text: "People expect extracted answers — pages that bury them stay invisible.",
  },
  {
    k: "GENERATIVE",
    sub: "AI-assisted discovery",
    text: "AI systems summarize and cite what they can confidently understand.",
  },
];

export function DiscoveryChanged() {
  return (
    <section className="border-t border-[#EFEFEA] py-16 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="max-w-3xl">
            <h2 className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.12] text-balance">
              Search is no longer the only place your website needs to be{" "}
              <SpectralEnding>understood.</SpectralEnding>
            </h2>
          </div>
        </Reveal>

        {/* Evolving progression */}
        <div className="mt-14 max-w-xl mx-auto">
          {SURFACES.map((s, i) => (
            <Reveal key={s.k}>
              <div className="flex flex-col items-center">
                {i > 0 && <SpectralFlowLine vertical className="h-10" />}
                <div className="w-full border border-[#EFEFEA] bg-white px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-8">
                  <span className="font-mono text-xs font-bold tracking-[0.25em] text-[#121214] shrink-0 sm:w-32">
                    {s.k}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[#66666E]">{s.sub}</span>
                    <span className="block text-[11px] text-[#8C8C94] mt-1 leading-relaxed">{s.text}</span>
                  </span>
                </div>
              </div>
            </Reveal>
          ))}
          <p aria-hidden="true" className="mt-8 text-center text-[11px] font-mono text-[#B9B9B4] tracking-widest">
            DISCOVERY KEEPS EXPANDING — YOUR WEBSITE HAS TO KEEP UP
          </p>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── REPORT EXPLORER (signature) ─────────────────── */

type ExplorerTab = "overview" | "seo" | "aeo" | "geo" | "issues" | "fixes";

const TABS: { id: ExplorerTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "seo", label: "SEO" },
  { id: "aeo", label: "AEO" },
  { id: "geo", label: "GEO" },
  { id: "issues", label: "Issues" },
  { id: "fixes", label: "Fixes" },
];

const PILLAR_COPY: Record<
  "seo" | "aeo" | "geo",
  { name: string; line: string }
> = {
  seo: {
    name: "Search Visibility",
    line: "Technical and structural signals that influence how search engines read your site — protocol health, metadata compliance, heading structure, crawl directives.",
  },
  aeo: {
    name: "Answer Visibility",
    line: "How clearly your content supports direct answers — question-shaped headings, focused sections, and phrasing a system can lift verbatim.",
  },
  geo: {
    name: "Generative Visibility",
    line: "How clearly your website communicates entities and context — structured data and signals AI systems rely on when they cite or summarize.",
  },
};

/** Illustrative sample figures — mirrored from the labeled demo report. */
const SAMPLE = { overall: 87, seo: 92, aeo: 84, geo: 81 };

export function ReportExplorer() {
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<ExplorerTab>("overview");

  return (
    <section className="border-t border-[#EFEFEA] py-16 sm:py-28 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="max-w-2xl">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              The Rankly model
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
              Know what to fix,{" "}
              <SpectralEnding>not just what to score.</SpectralEnding>
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed">
              Explore a simplified report. Switch views to see what Rankly measures —{" "}
              <span className="font-mono text-[11px] text-[#8C8C94]">
                illustrative sample data · live demo available
              </span>
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Report views"
            className="mt-10 inline-flex border border-[#EFEFEA] bg-white p-1 max-w-full overflow-x-auto"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`relative px-4 sm:px-5 py-2.5 min-h-[44px] text-xs font-mono uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                  tab === t.id ? "text-white" : "text-[#66666E] hover:text-[#121214]"
                }`}
              >
                {tab === t.id && !reduce && (
                  <motion.span
                    layoutId="explorer-pill"
                    className="absolute inset-0 bg-[#121214]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                {tab === t.id && reduce && <span className="absolute inset-0 bg-[#121214]" />}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>

          {/* Panel */}
          <div className="mt-6 border border-[#EFEFEA] bg-white relative overflow-hidden min-h-[340px]">
            <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
                className="p-6 sm:p-10"
              >
                {(tab === "overview" || tab === "seo" || tab === "aeo" || tab === "geo") && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
                    <div className="md:col-span-5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
                        Overall visibility
                      </span>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="font-mono text-5xl font-light text-[#121214]">
                          {SAMPLE.overall}
                        </span>
                        <span className="font-mono text-xs text-[#8C8C94]">/ 100</span>
                      </div>
                      <p className="mt-3 text-xs text-[#66666E] leading-relaxed max-w-xs">
                        {tab === "overview"
                          ? "One number backed by every finding below it — never an opaque grade."
                          : PILLAR_COPY[tab as "seo" | "aeo" | "geo"].line}
                      </p>
                    </div>

                    <div className="md:col-span-7 space-y-5" aria-hidden="true">
                      {(
                        [
                          ["Search · SEO", SAMPLE.seo],
                          ["Answers · AEO", SAMPLE.aeo],
                          ["Generative · GEO", SAMPLE.geo],
                        ] as const
                      ).map(([label, v], i) => {
                        const isActive =
                          tab !== "overview" &&
                          ((tab === "seo" && i === 0) ||
                            (tab === "aeo" && i === 1) ||
                            (tab === "geo" && i === 2));
                        return (
                          <motion.div
                            key={label}
                            animate={{ opacity: isActive || tab === "overview" ? 1 : 0.35 }}
                            transition={{ duration: 0.25 }}
                          >
                            <div className="flex items-baseline justify-between mb-1.5">
                              <span
                                className={`font-mono text-[10px] uppercase tracking-wider ${
                                  isActive ? "text-[#121214] font-semibold" : "text-[#66666E]"
                                }`}
                              >
                                {label}
                              </span>
                              <span
                                className={`font-mono text-sm ${
                                  isActive ? "spectral-text font-semibold" : "text-[#121214]"
                                }`}
                              >
                                {v}
                              </span>
                            </div>
                            <div className="h-[6px] bg-[#EFEFEA] overflow-hidden">
                              <div
                                className={`h-full ${isActive ? "spectrum-border" : "bg-[#121214]"}`}
                                style={{ width: `${v}%` }}
                              />
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tab === "issues" && (
                  <div className="space-y-4">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
                      Findings — severity ranked
                    </span>
                    {[
                      ["CRITICAL", "Missing meta description on a crawled template", "text-rose-700"],
                      ["HIGH", "FAQ schema absent on question-led pages", "text-amber-700"],
                      ["MEDIUM", "Image alt text gaps in the blog archive", "text-amber-700"],
                    ].map(([sev, txt, tone]) => (
                      <div
                        key={txt}
                        className="flex items-start gap-3 border-l-2 border-[#EFEFEA] pl-4 py-2"
                      >
                        <AlertCircle
                          className={`h-4 w-4 mt-px shrink-0 ${tone}`}
                          aria-hidden="true"
                        />
                        <span className="text-xs text-[#66666E]">
                          <span className={`font-mono text-[10px] uppercase tracking-wider mr-2 ${tone}`}>
                            {sev}
                          </span>
                          {txt}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {tab === "fixes" && (
                  <div className="space-y-4">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
                      Prioritized recommendations
                    </span>
                    {[
                      ["01", "Add unique meta descriptions across templates"],
                      ["02", "Publish FAQ schema for question-led content"],
                      ["03", "Tighten entity clarity in page titles"],
                    ].map(([n, txt]) => (
                      <div key={n} className="flex items-baseline gap-4 border-b border-[#EFEFEA] pb-3">
                        <span className="font-mono text-[11px] text-violet-700">{n}</span>
                        <span className="text-xs text-[#66666E]">{txt}</span>
                      </div>
                    ))}
                    <Link
                      href="/audit/demo"
                      className="group inline-flex items-center gap-1.5 pt-1 font-mono text-[11px] text-[#121214] hover:text-violet-700 transition-colors"
                    >
                      <span>Open the full live demo report</span>
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ─────────────────── TRANSPARENCY ─────────────────── */

export function TrustSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-14 sm:py-24 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-3xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            Transparency
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
            Clear scoring. Explainable findings.{" "}
            <SpectralEnding>No mystery grades.</SpectralEnding>
          </h2>
          <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed max-w-2xl">
            Rankly uses detected website signals and structured analysis to produce every
            report — status codes, metadata, structure, and content findings you can open
            and inspect. No perfect predictions, no guaranteed ranking improvements, and
            no grades that appear from nowhere.
          </p>
          <Link
            href="/how-it-works"
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-mono text-[#66666E] hover:text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] transition-colors"
          >
            Read the methodology
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

const OUTCOMES = [
  {
    k: "See the signals",
    text: "Understand what Rankly actually detected — every finding traces to something real on the page.",
  },
  {
    k: "Understand the impact",
    text: "Know why a finding matters before you spend time on it.",
  },
  {
    k: "Know what to do next",
    text: "Get prioritized actions rather than a wall of undifferentiated recommendations.",
  },
];

/* ─────────────────── MEET RANKLY (interactive workflow) ─────────────────── */

const MEET = [
  {
    k: "WEBSITE",
    label: "What Rankly receives",
    text: "A single public URL. Nothing installed, nothing configured — Rankly starts from what your site already shows the world.",
  },
  {
    k: "ANALYSIS",
    label: "What Rankly checks",
    text: "Deterministic checks across structure, metadata, content, and AI-readiness signals — every finding tied to evidence.",
  },
  {
    k: "INTELLIGENCE REPORT",
    label: "What you actually get",
    text: "Scores with evidence, strengths and gaps, and prioritized actions — in one structured report.",
  },
];

export function MeetRankly() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  return (
    <section className="border-t border-[#EFEFEA] py-16 sm:py-28 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="max-w-2xl mb-12">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Meet Rankly
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
              From URL to <SpectralEnding>understanding.</SpectralEnding>
            </h2>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Stage buttons */}
          <Reveal className="lg:col-span-5">
            <div className="space-y-3" role="tablist" aria-label="How Rankly works">
              {MEET.map((m, i) => {
                const isActive = active === i;
                return (
                  <button
                    key={m.k}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActive(i)}
                    onMouseEnter={() => !reduce && setActive(i)}
                    className={`w-full flex items-center justify-between border px-5 py-4 min-h-[64px] text-left transition-colors cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                      isActive ? "border-[#121214] bg-[#FCFCFB]" : "border-[#EFEFEA] bg-white hover:border-[#C9C9C4]"
                    }`}
                  >
                    <span className="flex items-center gap-4 min-w-0">
                      <span className={`font-mono text-xs ${isActive ? "text-violet-700 font-bold" : "text-[#C9C9C4]"}`}>
                        0{i + 1}
                      </span>
                      <span className={`font-mono text-sm tracking-wider ${isActive ? "text-[#121214] font-semibold" : "text-[#66666E]"}`}>
                        {m.k}
                      </span>
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-all ${
                        isActive ? "text-[#121214] translate-x-0" : "text-[#C9C9C4] -translate-x-1 opacity-0 group-hover:opacity-100"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </Reveal>

          {/* Contextual panel */}
          <Reveal delay={0.06} className="lg:col-span-7">
            <div className="border border-[#EFEFEA] bg-[#FCFCFB] relative overflow-hidden min-h-[220px]">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: "easeOut" }}
                  className="p-8 sm:p-10"
                >
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
                    {MEET[active].label}
                  </span>
                  <p className="mt-3 text-base sm:text-lg font-light text-[#121214] leading-snug max-w-md">
                    {MEET[active].text}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── WHY RANKLY (interactive principles) ─────────────────── */

const PRINCIPLES = [
  {
    k: "SEE THE SIGNALS",
    headline: "Nothing hides behind the number.",
    text: "Every finding traces to something Rankly actually detected — a missing tag, a slow response, a structural gap.",
    visual: ["HTTPS ✓", "Canonical ✓", "Schema —", "Meta length ✓"],
  },
  {
    k: "UNDERSTAND THE IMPACT",
    headline: "Context before effort.",
    text: "Each finding explains why it matters, so attention goes where visibility actually moves.",
    visual: ["Answer readiness ↓", "Crawl clarity ✓", "Entity confidence ↓"],
  },
  {
    k: "KNOW WHAT TO FIX",
    headline: "Priorities, not noise.",
    text: "Recommendations arrive ranked by severity and effort — start with what changes the picture.",
    visual: ["1. Critical fix", "2. High impact", "3. Quick win"],
  },
];

export function OutcomesSection() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  return (
    <section className="border-t border-[#EFEFEA] py-16 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">Why Rankly</span>
        <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight text-[#121214]">
          Built for clarity, not vanity metrics.
        </h2>
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Selectable principles */}
          <div className="lg:col-span-6 border-t border-[#EFEFEA]" role="tablist" aria-label="Why Rankly">
            {PRINCIPLES.map((p, i) => {
              const isActive = active === i;
              return (
                <button
                  key={p.k}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActive(i)}
                  onMouseEnter={() => !reduce && setActive(i)}
                  className={`w-full text-left py-7 border-b border-[#EFEFEA] transition-colors cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                    isActive ? "" : "hover:bg-[#FCFCFB]"
                  }`}
                >
                  <span className="flex items-baseline gap-4">
                    <span className={`font-mono text-[10px] ${isActive ? "text-violet-700" : "text-[#C9C9C4]"}`}>
                      0{i + 1}
                    </span>
                    <span
                      className={`text-lg sm:text-2xl font-light tracking-tight transition-colors ${
                        isActive ? "text-[#121214]" : "text-[#9E9EA4]"
                      }`}
                    >
                      {p.k}
                    </span>
                  </span>
                  {/* Mobile inline text */}
                  <span className={`block lg:hidden mt-2 text-xs text-[#66666E] leading-relaxed ${isActive ? "" : "hidden"}`}>
                    {p.text}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Supporting visual panel */}
          <Reveal delay={0.06} className="lg:col-span-6 lg:sticky lg:top-24">
            <div className="border border-[#EFEFEA] bg-white p-8 relative overflow-hidden min-h-[260px]">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: "easeOut" }}
                >
                  <h3 className="text-lg font-light text-[#121214]">{PRINCIPLES[active].headline}</h3>
                  <p className="mt-2.5 text-xs text-[#66666E] leading-relaxed max-w-sm">
                    {PRINCIPLES[active].text}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2" aria-hidden="true">
                    {PRINCIPLES[active].visual.map((v) => (
                      <span
                        key={v}
                        className="px-2.5 py-1 border border-[#EFEFEA] bg-[#FCFCFA] font-mono text-[10px] text-[#66666E]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ─────────────── VERIFICATION SCOPE (What Rankly checks & boundaries) ─────────────── */

export function VerificationScopeSection() {
  return (
    <section aria-labelledby="verification-scope-heading" className="border-t border-[#EFEFEA] py-16 sm:py-24 bg-[#FAFAF8]">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl mb-12">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            Diagnostic Scope & Boundaries
          </span>
          <h2 id="verification-scope-heading" className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight text-[#121214]">
            What Rankly can verify — and{" "}
            <SpectralEnding>what we never claim.</SpectralEnding>
          </h2>
          <p className="mt-4 text-sm sm:text-base text-[#66666E] leading-relaxed">
            Rankly is built on verifiable, deterministic analysis. We test explicit public signals and distinguish verified facts from speculation.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          {/* What Rankly Verifies */}
          <div className="border border-[#EFEFEA] bg-white p-7 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0" />
              <h3 className="text-lg font-medium text-[#121214]">What Rankly Verifies Automatically</h3>
              <p className="basis-full text-xs sm:text-sm text-[#3B3B40] leading-relaxed">
                Rankly automatically verifies technical SEO signals, answer-engine structure, and
                generative-visibility readiness for any public URL. Rankly checks transport security,
                metadata, canonical declarations, robots directives, sitemaps, heading hierarchy, links,
                images, question coverage, FAQ synchronization, entity graphs, sameAs corroboration, and
                attribution markers.
              </p>
            </div>
            <ul className="space-y-3.5 text-xs sm:text-sm text-[#3B3B40]">
              <li className="flex items-start gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0 mt-2" />
                <span>
                  <strong className="font-medium text-[#121214]">Technical SEO signals:</strong> HTTP response codes, SSL/TLS transport security, meta title tags, meta descriptions, canonical declarations, robots.txt directives, XML sitemaps, heading hierarchy (H1–H3), internal/external links, image alt-text, and Open Graph previews.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0 mt-2" />
                <span>
                  <strong className="font-medium text-[#121214]">Answer engine optimization (AEO):</strong> Explicit question-shaped headings, 40–60 word direct answer summaries, answer proximity, visible FAQ structures, and Schema.org FAQPage JSON-LD synchronization.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0 mt-2" />
                <span>
                  <strong className="font-medium text-[#121214]">Generative visibility readiness (GEO):</strong> Organization and WebSite schema graphs, official sameAs profile links, author and publisher attribution, and semantic data tables (<code className="font-mono text-xs bg-[#F4F4F0] px-1 py-0.5">&lt;table&gt;</code>).
                </span>
              </li>
            </ul>
          </div>

          {/* What Rankly Cannot Verify */}
          <div className="border border-dashed border-[#D4D4D0] bg-[#FCFCFB] p-7 sm:p-8 space-y-5">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#8C8C94] shrink-0" />
              <h3 className="text-lg font-medium text-[#121214]">Honest Technical Boundaries</h3>
            </div>
            <ul className="space-y-3.5 text-xs sm:text-sm text-[#66666E]">
              <li className="flex items-start gap-2.5">
                <span className="text-[#8C8C94] font-mono text-xs shrink-0 mt-0.5">—</span>
                <span>
                  <strong className="font-medium text-[#121214]">No keyword ranking guarantees:</strong> Rankly measures on-page and crawlable signals; it does not connect to private Google Search Console data or guarantee SERP positions.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-[#8C8C94] font-mono text-xs shrink-0 mt-0.5">—</span>
                <span>
                  <strong className="font-medium text-[#121214]">No guaranteed AI citations:</strong> Proprietary models (ChatGPT, Gemini, Claude, Perplexity) use closed retrieval pipelines. Rankly measures discoverability readiness, not model outputs.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-[#8C8C94] font-mono text-xs shrink-0 mt-0.5">—</span>
                <span>
                  <strong className="font-medium text-[#121214]">Public page analysis:</strong> Audits inspect the submitted public URL and auxiliary crawl files, not password-protected pages or complete private intranets.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Contextual navigation grid to analyzers */}
        <div className="mt-10 pt-8 border-t border-[#EFEFEA]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#8C8C94] block mb-4">
            Targeted Diagnostic Tools
          </span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/seo-analyzer"
              className="group border border-[#EFEFEA] bg-white p-4 hover:border-[#B9B9B4] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#121214] group-hover:text-violet-700">
                <span>Inspect SEO signals</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-xs text-[#66666E]">Technical crawlability, metadata, canonicals, and schema.</p>
            </Link>
            <Link
              href="/aeo-analyzer"
              className="group border border-[#EFEFEA] bg-white p-4 hover:border-[#B9B9B4] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#121214] group-hover:text-violet-700">
                <span>Analyze answer readiness</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-xs text-[#66666E]">Question subheadings, direct answers, and FAQ schema.</p>
            </Link>
            <Link
              href="/geo-analyzer"
              className="group border border-[#EFEFEA] bg-white p-4 hover:border-[#B9B9B4] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#121214] group-hover:text-violet-700">
                <span>Explore GEO analyzer</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-xs text-[#66666E]">Entity clarity, sameAs profiles, and attribution context.</p>
            </Link>
            <Link
              href="/ai-visibility"
              className="group border border-[#EFEFEA] bg-white p-4 hover:border-[#B9B9B4] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#121214] group-hover:text-violet-700">
                <span>Read AI visibility guide</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-1 text-xs text-[#66666E]">Learn how generative search engines ingest web entities.</p>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}