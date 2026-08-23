"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Search,
  MessageSquare,
  Bot,
  Globe,
  X,
} from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { Reveal } from "@/components/ui/reveal";
import { SpectralFlowLine } from "@/components/ui/motion-primitives";
import { NYXEN_SOCIALS, NYXEN_SUPPORT_URL, HeartSupportIcon } from "@/components/ui/social-icons";

/* ------------------------------------------------------------------ */
/*  Shared data                                                        */
/* ------------------------------------------------------------------ */

type PillarId = "search" | "answers" | "generative";

const PILLARS: Record<
  PillarId,
  {
    tag: string;
    name: string;
    line: string;
    checks: string[];
    why: string;
  }
> = {
  search: {
    tag: "SEO",
    name: "Search",
    line: "How your website communicates with traditional search systems.",
    checks: [
      "Technical health — HTTPS, response timing, canonical tags",
      "Metadata — titles, descriptions, Open Graph, Twitter cards",
      "Structure — heading hierarchy, robots.txt, XML sitemaps",
    ],
    why: "Without solid search foundations, nothing else gets read.",
  },
  answers: {
    tag: "AEO",
    name: "Answers",
    line: "How clearly your content supports direct answers and question-driven discovery.",
    checks: [
      "Question-shaped headings and focused sections",
      "Content clarity — extractable, quotable phrasing",
      "Structured information that supports direct responses",
    ],
    why: "Answer engines quote pages whose answers are easy to lift.",
  },
  generative: {
    tag: "GEO",
    name: "Generative",
    line: "How clearly your website communicates entities, context, and information for generative discovery.",
    checks: [
      "JSON-LD structured data and schema coverage",
      "Entity clarity across titles, headings, and copy",
      "Context signals that support summarization and citation",
    ],
    why: "AI systems cite what they can confidently understand.",
  },
};

const PIPELINE = [
  { n: "01", t: "Discover", d: "Rankly retrieves accessible website information." },
  { n: "02", t: "Understand", d: "It evaluates structure, content, metadata, and other supported signals." },
  { n: "03", t: "Score", d: "The scoring system produces structured SEO, AEO, and GEO insights." },
  { n: "04", t: "Explain", d: "The report shows why each finding matters." },
  { n: "05", t: "Prioritize", d: "Recommendations focus attention on what to improve first." },
];

const SHELF = [
  { href: "/", title: "Rankly", desc: "Website intelligence for the AI search era.", here: true },
  { href: "https://venzai.tech", title: "Venz AI", desc: "AI-powered tools and experiences.", here: false },
  { href: "https://nychat.nyxen.in", title: "NyChat", desc: "A privacy-focused communication experience.", here: false },
];

/* ------------------------------------------------------------------ */
/*  Interactive visibility canvas                                      */
/* ------------------------------------------------------------------ */

const CANVAS_INFO: Record<PillarId | "default", string> = {
  default: "Hover a system to see how Rankly reads it.",
  search: "Search systems crawl, index, and rank — Rankly checks the signals they rely on.",
  answers: "Answer engines extract direct responses — Rankly checks how quotable your content is.",
  generative: "Generative AI summarizes and cites — Rankly checks the context signals behind that.",
};

function VisibilityCanvas() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<PillarId | null>(null);

  const nodes: { id: PillarId; label: string; x: string; y: string; Icon: typeof Search }[] = [
    { id: "search", label: "SEARCH", x: "50%", y: "6%", Icon: Search },
    { id: "answers", label: "ANSWERS", x: "10%", y: "78%", Icon: MessageSquare },
    { id: "generative", label: "GENERATIVE", x: "90%", y: "78%", Icon: Bot },
  ];

  return (
    <div>
      {/* Desktop / tablet diagram */}
      <div
        className="relative hidden sm:block mx-auto w-full max-w-[520px]"
        style={{ aspectRatio: "10 / 8" }}
        onMouseLeave={() => setActive(null)}
      >
        <svg viewBox="0 0 400 320" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="about-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="50%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          {/* neutral base lines: center → each system */}
          <line x1="200" y1="160" x2="200" y2="52" stroke="#E7E7E2" strokeWidth="1" />
          <line x1="200" y1="160" x2="76" y2="252" stroke="#E7E7E2" strokeWidth="1" />
          <line x1="200" y1="160" x2="324" y2="252" stroke="#E7E7E2" strokeWidth="1" />
          {/* active connection — spectral, drawn over */}
          {active && (
            <line
              x1="200"
              y1="160"
              x2={active === "search" ? 200 : active === "answers" ? 76 : 324}
              y2={active === "search" ? 52 : 252}
              stroke="url(#about-grad)"
              strokeWidth="1.6"
            />
          )}
          {active && !reduce && (
            <circle r="3" fill="url(#about-grad)">
              <animateMotion
                dur="2.6s"
                repeatCount="indefinite"
                path={
                  active === "search"
                    ? "M200 160 L200 52"
                    : active === "answers"
                      ? "M200 160 L76 252"
                      : "M200 160 L324 252"
                }
              />
            </circle>
          )}
        </svg>

        {/* Center: your website */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
          <span className="inline-flex items-center gap-2 border border-[#121214] bg-white px-4 py-2.5 shadow-[0_2px_10px_rgba(18,18,20,0.06)]">
            <Globe className="h-4 w-4 text-[#121214]" aria-hidden="true" />
            <span className="font-mono text-xs font-semibold tracking-wider text-[#121214]">
              YOUR WEBSITE
            </span>
          </span>
        </div>

        {/* System nodes */}
        {nodes.map((n) => {
          const isActive = active === n.id;
          return (
            <button
              key={n.id}
              type="button"
              onMouseEnter={() => setActive(n.id)}
              onFocus={() => setActive(n.id)}
              onClick={() => setActive(n.id)}
              aria-pressed={isActive}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2 cursor-pointer outline-none group"
              style={{ left: n.x, top: n.y }}
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-full border bg-white transition-colors duration-200 ${
                  isActive ? "border-transparent p-[1.5px]" : "border-[#D4D4D0] group-hover:border-[#B9B9B4]"
                }`}
              >
                {isActive ? (
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-white">
                    <n.Icon className="h-4 w-4 text-[#121214]" strokeWidth={1.5} />
                  </span>
                ) : (
                  <n.Icon className="h-4 w-4 text-[#8C8C94] group-hover:text-[#121214]" strokeWidth={1.5} />
                )}
              </span>
              <span
                className={`font-mono text-[9px] tracking-[0.2em] transition-colors ${
                  isActive ? "text-[#121214] font-semibold" : "text-[#9E9EA4]"
                }`}
              >
                {n.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Shared explanation */}
      <div className="mt-6 sm:mt-2 min-h-[44px] text-center" aria-live="polite">
        <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed max-w-md mx-auto">
          {active ? CANVAS_INFO[active] : CANVAS_INFO.default}
        </p>
      </div>

      {/* Mobile: compact stacked interaction */}
      <div className="sm:hidden mt-8 space-y-2" role="tablist" aria-label="Discovery systems">
        {nodes.map((n) => {
          const isActive = active === n.id;
          return (
            <button
              key={n.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(isActive ? null : n.id)}
              className={`w-full flex items-center justify-between border px-4 py-3.5 min-h-[52px] text-left transition-colors cursor-pointer ${
                isActive ? "border-[#121214] bg-[#FCFCFB]" : "border-[#EFEFEA] bg-white hover:border-[#C9C9C4]"
              }`}
            >
              <span className="flex items-center gap-3">
                <n.Icon className="h-4 w-4 text-[#121214]" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-mono text-[11px] tracking-[0.18em] text-[#121214]">{n.label}</span>
              </span>
              {isActive ? (
                <X className="h-3.5 w-3.5 text-[#8C8C94]" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5 text-[#B9B9B4]" aria-hidden="true" />
              )}
            </button>
          );
        })}
        <div className="min-h-[40px] pt-2" aria-live="polite">
          <p className="text-xs text-[#66666E] leading-relaxed">
            {active ? CANVAS_INFO[active] : CANVAS_INFO.default}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Interactive pillar tabs                                            */
/* ------------------------------------------------------------------ */

function PillarTabs() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<PillarId>("search");
  const p = PILLARS[active];

  return (
    <div>
      {/* Segmented control */}
      <div
        role="tablist"
        aria-label="Analysis pillars"
        className="inline-flex border border-[#EFEFEA] bg-white p-1 max-w-full overflow-x-auto"
      >
        {(Object.keys(PILLARS) as PillarId[]).map((id) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(id)}
              className={`relative px-4 sm:px-5 py-2.5 min-h-[44px] text-xs font-mono uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                isActive ? "text-white" : "text-[#66666E] hover:text-[#121214]"
              }`}
            >
              {isActive && !reduce && (
                <motion.span
                  layoutId="pillar-pill"
                  className="absolute inset-0 bg-[#121214]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              {isActive && reduce && <span className="absolute inset-0 bg-[#121214]" />}
              <span className="relative">{PILLARS[id].tag}</span>
            </button>
          );
        })}
      </div>

      {/* Content panel */}
      <div className="mt-8 border border-[#EFEFEA] bg-white relative overflow-hidden min-h-[240px]">
        <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="p-6 sm:p-10"
          >
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
                {p.tag}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#121214] font-semibold">
                {p.name}
              </span>
            </div>
            <p className="mt-3 text-lg sm:text-xl font-light text-[#121214] leading-snug max-w-2xl">
              {p.line}
            </p>
            <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block mb-3">
                  What Rankly checks
                </span>
                <ul className="space-y-2.5">
                  {p.checks.map((c) => (
                    <li key={c} className="flex items-start gap-2.5 text-xs text-[#66666E] leading-relaxed">
                      <Check className="h-3.5 w-3.5 mt-px shrink-0 text-[#121214]" strokeWidth={2.5} aria-hidden="true" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="md:border-l md:border-[#EFEFEA] md:pl-8">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block mb-3">
                  Why it matters
                </span>
                <p className="text-xs text-[#121214] leading-relaxed">{p.why}</p>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Interactive score example (illustrative only)                      */
/* ------------------------------------------------------------------ */

function ScoreExample() {
  const reduce = useReducedMotion();
  const [signals, setSignals] = useState({ good: true, missing: true, critical: false });
  const score = Math.max(
    0,
    Math.min(100, 70 + (signals.good ? 15 : -10) + (signals.missing ? -12 : 8) + (signals.critical ? -25 : 10))
  );
  const tone =
    score >= 80 ? "bg-emerald-600" : score >= 60 ? "bg-amber-500" : "bg-rose-500";

  const toggles = [
    { id: "good" as const, mark: "✓", label: "GOOD SIGNAL", sub: "present and healthy", on: signals.good, color: "text-emerald-700" },
    { id: "missing" as const, mark: "−", label: "MISSING SIGNAL", sub: "expected but absent", on: signals.missing, color: "text-amber-700" },
    { id: "critical" as const, mark: "!!", label: "CRITICAL ISSUE", sub: "blocks visibility", on: signals.critical, color: "text-rose-700" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
      {/* Signal toggles */}
      <div className="space-y-3" role="group" aria-label="Illustrative signal toggles">
        {toggles.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.on}
            onClick={() => setSignals((s) => ({ ...s, [t.id]: !s[t.id] }))}
            className={`w-full flex items-center justify-between border px-4 py-3.5 min-h-[56px] text-left transition-colors cursor-pointer ${
              t.on ? "border-[#121214] bg-white" : "border-[#EFEFEA] bg-[#FCFCFA] opacity-60"
            }`}
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <span
                className={`font-mono text-sm font-bold w-6 text-center shrink-0 ${t.on ? t.color : "text-[#C9C9C4]"}`}
                aria-hidden="true"
              >
                {t.mark}
              </span>
              <span className="min-w-0">
                <span className="block font-mono text-[11px] font-semibold tracking-wider text-[#121214]">
                  {t.label}
                </span>
                <span className="block text-[11px] text-[#8C8C94]">{t.sub}</span>
              </span>
            </span>
            <span
              className={`font-mono text-[10px] uppercase tracking-wider shrink-0 ${
                t.on ? "text-[#121214]" : "text-[#C9C9C4]"
              }`}
            >
              {t.on ? "counted" : "off"}
            </span>
          </button>
        ))}
      </div>

      {/* Illustrative score */}
      <div className="border border-[#EFEFEA] bg-white p-8 text-center relative overflow-hidden">
        <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-60" />
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
          Illustrative score
        </span>
        <div className="mt-3 flex items-baseline justify-center gap-2">
          <span className="font-mono text-6xl font-light text-[#121214] leading-none">{score}</span>
          <span className="font-mono text-xs text-[#8C8C94]">/ 100</span>
        </div>
        <div className="mt-5 h-[6px] bg-[#EFEFEA] overflow-hidden" aria-hidden="true">
          <motion.div
            className={`h-full ${tone}`}
            animate={{ width: `${score}%` }}
            transition={reduce ? { duration: 0 } : { duration: 0.5, ease: "easeOut" }}
          />
        </div>
        <p className="mt-5 text-[11px] text-[#8C8C94] leading-relaxed max-w-xs mx-auto">
          A simplified illustration of the idea — signals are counted, critical issues
          weigh heavily, and the real formula stays consistent across every report.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Story page                                                         */
/* ------------------------------------------------------------------ */

export function AboutStory() {
  return (
    <main>
      {/* ─── HERO — the question has changed ─── */}
      <header className="border-b border-[#EFEFEA] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">About Rankly</span>
          <h1 className="mt-5 text-4xl sm:text-6xl font-light tracking-tight leading-[1.1] max-w-3xl text-balance">
            The question isn&apos;t just &ldquo;Where do I rank?&rdquo;
          </h1>
          <p className="mt-6 text-xl sm:text-3xl font-light tracking-tight leading-snug max-w-2xl">
            It&apos;s: &ldquo;Can my website be{" "}
            <SpectralEnding>understood?</SpectralEnding>&rdquo;
          </p>
          <p className="mt-6 max-w-2xl text-sm sm:text-base text-[#66666E] leading-relaxed">
            Rankly is a website intelligence platform that helps people understand how
            their websites are represented across Search, Answers, and Generative AI.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors"
            >
              <span>Analyze a website</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-1.5 border border-[#D4D4D0] bg-white px-5 py-2.5 min-h-[44px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
            >
              How it works
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6">
        {/* ─── INTERACTIVE VISIBILITY CANVAS ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="text-center max-w-2xl mx-auto mb-12">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                The visibility canvas
              </span>
              <h2 className="mt-3 text-2xl sm:text-4xl font-light tracking-tight leading-tight">
                One website. <SpectralEnding>Three ways to be read.</SpectralEnding>
              </h2>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <VisibilityCanvas />
          </Reveal>
        </section>

        {/* ─── 01 / WHAT IS RANKLY ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <Reveal className="lg:col-span-5">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                01 / What is Rankly?
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
                Website intelligence for the{" "}
                <SpectralEnding>changing web.</SpectralEnding>
              </h2>
              <div className="mt-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest">
                {["SEO", "AEO", "GEO"].map((t, i) => (
                  <React.Fragment key={t}>
                    {i > 0 && <span className="text-[#D4D4D0]">·</span>}
                    <span className="px-2 py-1 border border-[#EFEFEA] bg-white text-[#121214]">{t}</span>
                  </React.Fragment>
                ))}
              </div>
            </Reveal>
            <Reveal delay={0.08} className="lg:col-span-7 lg:pt-9">
              <p className="text-sm sm:text-base text-[#66666E] leading-relaxed max-w-xl">
                Rankly analyzes publicly accessible website signals and turns them into a
                structured understanding of how a website performs across SEO, AEO, and
                GEO — with every finding traced to something actually present on the page.
              </p>
              <p className="mt-4 text-xs text-[#8C8C94] leading-relaxed max-w-xl">
                Rankly doesn&apos;t control search engines or AI systems, and doesn&apos;t predict
                their behavior. It makes your side of the conversation as clear as
                possible.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ─── THREE LAYERS — INTERACTIVE ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                02 / Three layers
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
                Pick a layer. <SpectralEnding>See what we check.</SpectralEnding>
              </h2>
            </div>
          </Reveal>
          <div className="mt-10">
            <PillarTabs />
          </div>
        </section>

        {/* ─── WHY IT MATTERS ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="max-w-2xl mb-14">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                03 / Why it matters
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
                The web is becoming more than a{" "}
                <SpectralEnding>search box.</SpectralEnding>
              </h2>
            </div>
          </Reveal>
          <div className="max-w-xl mx-auto">
            {["Search", "Answers", "Generative"].map((stage, i) => (
              <Reveal key={stage}>
                <div className="flex flex-col items-center">
                  {i > 0 && <SpectralFlowLine vertical className="h-12" />}
                  <div className="text-center py-2">
                    <span className="font-mono text-sm font-semibold tracking-[0.25em] text-[#121214]">
                      {stage.toUpperCase()}
                    </span>
                    <p className="mt-1.5 text-xs text-[#66666E] max-w-sm mx-auto leading-relaxed">
                      {
                        [
                          "Where discovery started — and still matters.",
                          "Where people now expect direct, extracted answers.",
                          "Where AI systems summarize, recommend, and cite.",
                        ][i]
                      }
                    </p>
                  </div>
                </div>
              </Reveal>
            ))}
            <Reveal>
              <p className="mt-10 text-center text-sm text-[#121214] max-w-md mx-auto leading-relaxed">
                People discover information in multiple ways — so websites need to be
                understandable in multiple contexts.{" "}
                <span className="spectral-text-static">That&apos;s where Rankly fits.</span>
              </p>
            </Reveal>
          </div>
        </section>

        {/* ─── WHAT WE DO — PIPELINE ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="max-w-2xl mb-14">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                04 / What we do
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
                One flowing <SpectralEnding>system.</SpectralEnding>
              </h2>
            </div>
          </Reveal>
          <div className="max-w-xl mx-auto">
            {PIPELINE.map((p, i) => (
              <Reveal key={p.n}>
                <div className="flex gap-6">
                  <div className="flex flex-col items-center">
                    <span className="font-mono text-[11px] text-[#B9B9B4] pt-0.5">{p.n}</span>
                    {i < PIPELINE.length - 1 && <SpectralFlowLine vertical className="flex-1 my-2" />}
                  </div>
                  <div className="pb-10 min-w-0">
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-widest text-[#121214]">
                      {p.t}
                    </h3>
                    <p className="mt-2 text-xs text-[#66666E] leading-relaxed max-w-md">{p.d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ─── SCORE PHILOSOPHY ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="max-w-2xl mb-12">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                05 / Score philosophy
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
                A score should be <SpectralEnding>earned.</SpectralEnding>
              </h2>
              <p className="mt-4 text-sm text-[#66666E] leading-relaxed">
                Rankly is designed to avoid giving every website an inflated score. Toggle
                the signals below to feel how findings shape a result — transparency, not
                a mystery grade.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <ScoreExample />
          </Reveal>
        </section>

        {/* ─── WHO CREATED RANKLY ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <Reveal className="lg:col-span-7">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                06 / Who created Rankly
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
                Built by people who <SpectralEnding>like building things.</SpectralEnding>
              </h2>
              <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed max-w-xl">
                Rankly is created by{" "}
                <a
                  href="https://yashshinde.is-a.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] hover:decoration-[#121214] transition-colors"
                >
                  Yash Shinde
                </a>{" "}
                under Nyxen — an independent product studio. No committees, no roadmaps
                by focus group. Just a builder shipping the tool he wanted to exist.
              </p>
            </Reveal>
            <Reveal delay={0.08} className="lg:col-span-5">
              <div className="border border-[#EFEFEA] bg-white p-6 flex items-center gap-5 max-w-sm lg:ml-auto">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#121214] text-white font-mono text-lg font-semibold shrink-0">
                  YS
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-[#121214] truncate">Yash Shinde</span>
                  <span className="block text-xs text-[#66666E] mt-0.5">Creator of Rankly · Nyxen</span>
                  <a
                    href="https://yashshinde.is-a.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-violet-700 hover:text-black transition-colors"
                  >
                    yashshinde.is-a.dev
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ─── WHAT IS NYXEN ─── */}
        <section className="py-16 sm:py-24 border-b border-[#EFEFEA]">
          <Reveal>
            <div className="max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                07 / What is Nyxen
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight">
                Part of something <SpectralEnding>bigger.</SpectralEnding>
              </h2>
              <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed max-w-xl">
                Nyxen is the product ecosystem behind Rankly — an independent studio
                building focused digital products for the modern web.
              </p>
              <a
                href="https://nyxen.in"
                target="_blank"
                rel="noopener noreferrer"
                className="group mt-7 inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Visit Nyxen</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          {/* Product shelf */}
          <div className="mt-14">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block mb-4">
              More from Nyxen
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#EFEFEA] divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFEA]">
              {SHELF.map((p) => {
                const inner = (
                  <>
                    <span className="flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold text-[#121214]">{p.title}</span>
                      {!p.here && (
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-[#B9B9B4] transition-all group-hover:text-[#121214] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="block text-[11px] text-[#66666E] mt-1.5 leading-relaxed">{p.desc}</span>
                    {p.here && (
                      <span className="mt-3 inline-block px-2 py-0.5 border border-violet-200 bg-violet-50/50 text-violet-900 font-mono text-[9px] uppercase tracking-wider">
                        You are here
                      </span>
                    )}
                  </>
                );
                return p.here ? (
                  <div key={p.title} className="p-6 bg-[#FCFCFB] min-h-[120px]">
                    {inner}
                  </div>
                ) : (
                  <a
                    key={p.title}
                    href={p.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group p-6 block min-h-[120px] hover:bg-[#FCFCFB] transition-colors"
                    aria-label={`${p.title} by Nyxen (opens in a new tab)`}
                  >
                    {inner}
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── STAY CONNECTED ─── */}
        <section className="py-14 sm:py-16 border-b border-[#EFEFEA]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block mb-3">
                Stay connected
              </span>
              <div className="flex items-center gap-2">
                {NYXEN_SOCIALS.map(({ href, label, Icon }) => (
                  <a
                    key={href}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="flex h-10 w-10 items-center justify-center border border-[#EFEFEA] bg-white text-[#8C8C94] hover:text-[#121214] hover:border-[#D4D4D0] transition-colors"
                  >
                    <Icon />
                  </a>
                ))}
                <a
                  href={NYXEN_SUPPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Support Rankly (opens in a new tab)"
                  className="flex h-10 w-10 items-center justify-center border border-[#EFEFEA] bg-white text-[#8C8C94] hover:text-rose-600 hover:border-rose-200 transition-colors"
                >
                  <HeartSupportIcon />
                </a>
              </div>
            </div>
            <div className="text-xs text-[#66666E] space-y-1.5 sm:text-right">
              <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="block font-mono text-[#121214] hover:underline underline-offset-2">
                nyxen.in
              </a>
              <Link href="/contact" className="block hover:text-[#121214] transition-colors">
                General contact
              </Link>
              <Link href="/contact?category=issue" className="block hover:text-[#121214] transition-colors">
                Report an issue
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* ─── FINAL CTA ─── */}
      <section className="py-20 sm:py-28 bg-white border-t border-[#EFEFEA] text-center">
        <Reveal>
          <h2 className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.12] max-w-2xl mx-auto text-balance">
            See what your website is <SpectralEnding>really saying.</SpectralEnding>
          </h2>
          <p className="mt-5 max-w-md mx-auto text-sm sm:text-base text-[#66666E] leading-relaxed">
            Understand the signals behind your website&apos;s visibility.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 bg-[#121214] text-white px-6 py-3 min-h-[46px] text-xs font-medium hover:bg-black transition-colors"
            >
              <span>Analyze your website</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 border border-[#D4D4D0] bg-white px-6 py-3 min-h-[46px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
            >
              Explore Rankly
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
