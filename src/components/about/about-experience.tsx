"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Globe,
  Search,
  MessageSquareText,
  Sparkles,
  ScanSearch,
  Layers,
  ListOrdered,
  Flag,
} from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { Reveal } from "@/components/ui/reveal";
import { NYXEN_SOCIALS } from "@/components/ui/social-icons";
import { ResponsiveLeaderboardPair } from "@/components/ads/banner-ad";

/**
 * ABOUT — editorial product story + technical manifesto.
 *
 * Narrative arc: quiet/editorial → structural/technical → Nyxen identity.
 * Every diagram is keyboard-accessible (buttons, not hover-only) and
 * collapses to vertical compositions on mobile. No fabricated facts.
 */

/* ───────────────────────── 1. HERO — THE SHIFT ───────────────────────── */

function Hero() {
  const reduce = useReducedMotion();
  return (
    <header className="relative border-b border-[#EFEFEA] overflow-hidden">
      {/* The evolving signal line — quiet gradient that deepens left→right */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-0 right-0 h-px"
        style={{
          background:
            "linear-gradient(90deg, #D4D4D0 0%, #D4D4D0 30%, #2563EB 55%, #7C3AED 75%, #DB2777 100%)",
          opacity: reduce ? 0.5 : 0.8,
        }}
      />
      <div className="mx-auto max-w-5xl px-5 sm:px-6 pt-12 sm:pt-20 pb-16 sm:pb-24">
        {/* Attribution mark sits above everything — Rankly is by Nyxen */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/branding/rankly-by-nyxen.png"
          alt="Rankly — by Nyxen"
          className="h-10 w-auto mb-8 opacity-90"
          draggable={false}
        />
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          About Rankly
        </span>
        <h1 className="mt-6 text-[2rem] leading-[1.12] sm:text-6xl font-light tracking-tight text-[#121214] text-balance max-w-3xl">
          The web is changing
          <br />
          how{" "}
          <SpectralEnding>visibility works.</SpectralEnding>
        </h1>
        <p className="mt-7 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
          For twenty years, one algorithm decided who was seen. Today a website
          answers to search engines, answer engines, and generative AI — three
          systems that read very differently. Rankly exists because almost no
          one is measuring all three.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-widest text-[#9E9EA4]">
          <span>Est. by Nyxen</span>
          <span aria-hidden="true">·</span>
          <span>Free core, forever</span>
          <span aria-hidden="true">·</span>
          <span>Read-only analysis</span>
        </div>
      </div>
    </header>
  );
}

/* ───────────────────── 2. INTERACTIVE — THE SHIFT ───────────────────── */

const SHIFT_STAGES = [
  {
    id: "search",
    era: "1998 —",
    name: "SEARCH",
    tagline: "Traditional discovery",
    copy: "Crawlers index pages and rank them against queries. Visibility meant keywords, backlinks, and technical hygiene — a game of matching documents to queries.",
    signal: "What Rankly checks: crawlability, metadata, structure, speed — the SEO foundation.",
  },
  {
    id: "answers",
    era: "2015 —",
    name: "ANSWERS",
    tagline: "Question-based discovery",
    copy: "Featured snippets, voice assistants, and answer boxes stopped listing pages and started speaking answers. Visibility became a question of extractability — can a system lift one complete, correct passage from your page?",
    signal: "What Rankly checks: question-first structure, self-contained passages, FAQ and schema alignment.",
  },
  {
    id: "generative",
    era: "2023 —",
    name: "GENERATIVE",
    tagline: "Context + entity + citation",
    copy: "AI systems synthesize answers from many sources and cite a few. Visibility now depends on whether a model understands who you are, trusts your context, and can attribute claims to you.",
    signal: "What Rankly checks: entity clarity, context completeness, attribution readiness.",
  },
] as const;

function TheShift() {
  const [active, setActive] = useState(0);
  const stage = SHIFT_STAGES[active];
  return (
    <section aria-labelledby="shift-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          01 — The shift
        </span>
        <h2 id="shift-heading" className="mt-3 text-2xl sm:text-4xl font-light tracking-tight max-w-2xl">
          Visibility used to be one game.
          <span className="block text-[#66666E]">Now it is three.</span>
        </h2>

        <div className="mt-12 grid gap-10 md:grid-cols-[280px_1fr] md:gap-16">
          {/* Stage selector — timeline on mobile, rail on desktop */}
          <ol className="relative space-y-0 md:space-y-6" aria-label="Discovery eras">
            <span
              aria-hidden="true"
              className="hidden md:block absolute left-[7px] top-2 bottom-2 w-px bg-[#EFEFEA]"
            />
            {SHIFT_STAGES.map((s, i) => {
              const on = i === active;
              return (
                <li key={s.id} className="relative">
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-pressed={on}
                    className="w-full text-left flex items-baseline gap-4 py-4 md:py-0 min-h-[56px] group focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600/40"
                  >
                    <span
                      aria-hidden="true"
                      className={`hidden md:block h-[15px] w-[15px] rounded-full border-2 shrink-0 self-center transition-colors ${
                        on ? "border-violet-600 bg-white" : "border-[#D4D4D0] bg-white"
                      }`}
                    />
                    <span className="min-w-0">
                      <span className={`block font-mono text-[10px] uppercase tracking-widest transition-colors ${on ? "text-[#121214]" : "text-[#B9B9B4]"}`}>
                        {s.era}
                      </span>
                      <span className={`block text-lg font-light tracking-tight transition-colors ${on ? "text-[#121214]" : "text-[#66666E] group-hover:text-[#121214]"}`}>
                        {s.name}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Active stage explanation */}
          <div aria-live="polite" className="min-w-0">
            <motion.div
              key={stage.id}
              initial={false}
              animate={{ opacity: 1 }}
              className="border-l-2 border-[#EFEFEA] pl-6 sm:pl-8"
            >
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#9E9EA4]">
                {stage.tagline}
              </span>
              <p className="mt-4 text-base sm:text-lg text-[#3B3B40] leading-relaxed max-w-xl">
                {stage.copy}
              </p>
              <p className="mt-5 font-mono text-xs text-[#66666E] leading-relaxed max-w-xl">
                {stage.signal}
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── 3. WHAT IS RANKLY — editorial split ─────────────── */

function WhatIsRankly() {
  return (
    <section aria-labelledby="what-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24 grid gap-8 md:grid-cols-[200px_1fr] md:gap-16">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E] md:pt-1">
          02 — What is Rankly
        </span>
        <div className="min-w-0 max-w-2xl">
          <p className="text-lg sm:text-2xl font-light leading-relaxed text-[#121214]">
            Rankly is website intelligence for the changing search landscape. It
            evaluates the public signals behind{" "}
            <span className="font-mono text-sm align-middle border border-[#EFEFEA] bg-white px-1.5 py-0.5">SEO</span>{" "}
            search visibility,{" "}
            <span className="font-mono text-sm align-middle border border-[#EFEFEA] bg-white px-1.5 py-0.5">AEO</span>{" "}
            answer readiness, and{" "}
            <span className="font-mono text-sm align-middle border border-[#EFEFEA] bg-white px-1.5 py-0.5">GEO</span>{" "}
            generative discoverability — then turns findings into priorities.
          </p>
          <p className="mt-6 text-sm text-[#66666E] leading-relaxed max-w-xl">
            No credentials, no injection, no tracking of your users. Rankly
            reads what any visitor could read — and measures it with explicit,
            deterministic rules. Every point in a report traces to a specific
            finding you can inspect.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── 4. MENTAL MODEL — technical diagram ─────────────── */

const MENTAL_MODEL = [
  { id: "website", name: "WEBSITE", icon: Globe, copy: "Any public URL. No signup required for the first audit." },
  { id: "signals", name: "SIGNALS", icon: ScanSearch, copy: "Read-only inspection: HTML, headers, robots.txt, sitemaps, metadata, structure." },
  { id: "interpretation", name: "INTERPRETATION", icon: Layers, copy: "Deterministic checks against explicit rules — the same rules, every time." },
  { id: "priorities", name: "PRIORITIES", icon: ListOrdered, copy: "Findings ranked by impact. An AI layer explains them; it never invents them." },
  { id: "action", name: "ACTION", icon: Flag, copy: "A short, concrete list of what to fix first — in the report, not a sales call." },
] as const;

function MentalModel() {
  const [active, setActive] = useState<number | null>(null);
  return (
    <section aria-labelledby="model-heading" className="border-b border-[#EFEFEA] bg-[#FCFCFA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          03 — Mental model
        </span>
        <h2 id="model-heading" className="mt-3 text-2xl sm:text-4xl font-light tracking-tight max-w-2xl">
          A pipeline, not a black box.
        </h2>

        <ol className="mt-12 space-y-0" aria-label="How Rankly processes a website">
          {MENTAL_MODEL.map((node, i) => {
            const Icon = node.icon;
            const on = active === i;
            return (
              <li key={node.id} className="relative">
                {i < MENTAL_MODEL.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[15px] top-8 bottom-0 w-px transition-colors ${on ? "bg-violet-400" : "bg-[#EFEFEA]"}`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setActive(on ? null : i)}
                  aria-expanded={on}
                  className="w-full flex items-center gap-5 py-4 text-left min-h-[56px] group focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600/40"
                >
                  <span
                    aria-hidden="true"
                    className={`h-8 w-8 shrink-0 border flex items-center justify-center transition-colors ${
                      on ? "border-violet-600 bg-white" : "border-[#E7E7E2] bg-white group-hover:border-[#B9B9B4]"
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${on ? "text-violet-700" : "text-[#8C8C94]"}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block font-mono text-xs tracking-wider transition-colors ${on ? "text-[#121214]" : "text-[#66666E]"}`}>
                      {node.name}
                    </span>
                    <span
                      className={`grid transition-[grid-template-rows] duration-200 ${on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                    >
                      <span className="overflow-hidden min-h-0">
                        <span className="block pt-1.5 text-xs text-[#66666E] leading-relaxed max-w-lg">
                          {node.copy}
                        </span>
                      </span>
                    </span>
                  </span>
                  <span aria-hidden="true" className="font-mono text-[10px] text-[#B9B9B4] shrink-0">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ───────────────────── 5. WHY IT MATTERS — oversized type ────────────── */

const WHY_TERMS = [
  { word: "DISCOVERABLE", copy: "Crawlers can reach, render, and index what you built." },
  { word: "UNDERSTANDABLE", copy: "Structure and metadata say what each page actually is." },
  { word: "ANSWERABLE", copy: "Complete passages can be lifted and quoted correctly." },
  { word: "CONTEXTUAL", copy: "Entities and relationships are clear enough to cite with confidence." },
];

function WhyItMatters() {
  return (
    <section aria-labelledby="why-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-28">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          04 — Why it matters
        </span>
        <h2 id="why-heading" className="mt-6 text-3xl sm:text-5xl font-light tracking-tight leading-[1.15] max-w-3xl text-balance">
          Being discoverable is no longer{" "}
          <SpectralEnding>enough.</SpectralEnding>
        </h2>
        <p className="mt-6 text-sm text-[#66666E] max-w-lg leading-relaxed">
          A website must now be four things at once. Rankly scores each one —
          separately, honestly.
        </p>
        <dl className="mt-12 space-y-8">
          {WHY_TERMS.map((t, i) => (
            <Reveal key={t.word}>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,320px)_1fr] sm:gap-10 items-baseline border-t border-[#EFEFEA] pt-6">
                <dt className="font-mono text-xl sm:text-3xl tracking-tight text-[#121214]">
                  <span className="text-[#C9C9C4] font-mono text-xs mr-3">{String(i + 1).padStart(2, "0")}</span>
                  {t.word}
                </dt>
                <dd className="text-sm text-[#66666E] leading-relaxed max-w-lg">{t.copy}</dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ──────────────── 6. SEO/AEO/GEO — one evolving system ───────────────── */

const BRANCHES = [
  {
    id: "search",
    name: "SEARCH",
    icon: Search,
    signals: ["Crawl & index health", "Metadata & canonicals", "Heading structure", "Performance basics"],
  },
  {
    id: "answer",
    name: "ANSWER",
    icon: MessageSquareText,
    signals: ["Question-first sections", "Extractable passages", "FAQ alignment", "Schema accuracy"],
  },
  {
    id: "generative",
    name: "GENERATIVE",
    icon: Sparkles,
    signals: ["Entity clarity", "Context-complete claims", "Consistent naming", "Attribution readiness"],
  },
] as const;

function PillarSystem() {
  const [active, setActive] = useState(0);
  const branch = BRANCHES[active];
  return (
    <section aria-labelledby="system-heading" className="border-b border-[#EFEFEA] bg-[#FCFCFA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          05 — One system, three readings
        </span>
        <h2 id="system-heading" className="mt-3 text-2xl sm:text-4xl font-light tracking-tight max-w-2xl">
          The same website. Three different readers.
        </h2>

        <div className="mt-12 grid gap-10 md:grid-cols-[1fr_320px] md:gap-16 items-start">
          {/* Radial diagram — bounded SVG, vertical list on mobile */}
          <div className="relative mx-auto w-full max-w-[420px]" aria-hidden="true">
            <svg viewBox="0 0 420 300" className="w-full h-auto block" role="presentation">
              {/* connectors */}
              {BRANCHES.map((b, i) => {
                const y = 40 + i * 110;
                const on = i === active;
                return (
                  <line
                    key={b.id}
                    x1={210} y1={150} x2={210} y2={y}
                    stroke={on ? "#7C3AED" : "#D4D4D0"}
                    strokeWidth={on ? 1.5 : 1}
                  />
                );
              })}
              {/* center node */}
              <rect x={150} y={128} width={120} height={44} fill="#121214" />
              <text x={210} y={155} textAnchor="middle" fill="#fff" fontFamily="monospace" fontSize={12} letterSpacing={2}>
                WEBSITE
              </text>
              {/* branch nodes */}
              {BRANCHES.map((b, i) => {
                const y = 40 + i * 110;
                const on = i === active;
                return (
                  <g key={b.id}>
                    <rect
                      x={160} y={y - 18} width={100} height={36}
                      fill={on ? "#fff" : "#fff"}
                      stroke={on ? "#7C3AED" : "#D4D4D0"}
                      strokeWidth={on ? 1.5 : 1}
                    />
                    <text x={210} y={y + 4} textAnchor="middle" fill={on ? "#121214" : "#8C8C94"} fontFamily="monospace" fontSize={10} letterSpacing={1.5}>
                      {b.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive selector + signal readout */}
          <div>
            <div role="tablist" aria-label="Discovery readers" className="flex flex-wrap gap-2">
              {BRANCHES.map((b, i) => (
                <button
                  key={b.id}
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => setActive(i)}
                  className={`min-h-[44px] px-4 border text-xs font-mono uppercase tracking-wider transition-colors ${
                    i === active
                      ? "border-[#121214] bg-[#121214] text-white"
                      : "border-[#E7E7E2] bg-white text-[#66666E] hover:border-[#B9B9B4]"
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
            <div aria-live="polite" className="mt-6 border border-[#EFEFEA] bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
                {branch.name} reads for
              </span>
              <ul className="mt-3 space-y-2">
                {branch.signals.map((s) => (
                  <li key={s} className="flex items-center gap-2.5 text-sm text-[#3B3B40]">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────── 7. AUDIT LIFECYCLE — pipeline ─────────────────── */

const PIPELINE = [
  { id: "input", name: "INPUT", copy: "A website URL" },
  { id: "inspect", name: "INSPECT", copy: "Publicly accessible signals" },
  { id: "analyze", name: "ANALYZE", copy: "SEO · AEO · GEO checks" },
  { id: "synthesize", name: "SYNTHESIZE", copy: "Findings + priorities" },
  { id: "report", name: "REPORT", copy: "Clear intelligence report" },
] as const;

function Pipeline() {
  return (
    <section aria-labelledby="pipeline-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          06 — The audit lifecycle
        </span>
        <h2 id="pipeline-heading" className="mt-3 text-2xl sm:text-4xl font-light tracking-tight max-w-2xl">
          From URL to understanding in five steps.
        </h2>
        <ol className="mt-12 grid gap-px bg-[#EFEFEA] border border-[#EFEFEA] md:grid-cols-5">
          {PIPELINE.map((p, i) => (
            <li key={p.id} className="bg-white p-5 min-w-0">
              <span className="font-mono text-[10px] text-[#B9B9B4]">{String(i + 1).padStart(2, "0")}</span>
              <span className="block font-mono text-xs tracking-wider text-[#121214] mt-1.5">{p.name}</span>
              <span className="block text-xs text-[#66666E] mt-1.5 leading-relaxed break-words">{p.copy}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 font-mono text-[11px] text-[#8C8C94]">
          Read-only. Deterministic. Every score traceable to a finding.
        </p>
      </div>
    </section>
  );
}

/* ─────────────────────── 8. FOUNDER — editorial ──────────────────────── */

function Founder() {
  return (
    <section aria-labelledby="founder-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-28 grid gap-8 md:grid-cols-[200px_1fr] md:gap-16">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E] md:pt-1">
          07 — Built by
        </span>
        <div className="min-w-0 max-w-2xl">
          <h2 id="founder-heading" className="text-3xl sm:text-5xl font-light tracking-tight">
            Yash Shinde
          </h2>
          <p className="mt-2 font-mono text-xs text-[#66666E]">
            Founder, Nyxen
          </p>
          <blockquote className="mt-8 border-l-2 border-[#EFEFEA] pl-6 text-base sm:text-lg text-[#3B3B40] leading-relaxed">
            We build products around problems we keep running into. Rankly started
            when AI answers began replacing the search results we had spent years
            optimizing for — and nothing existed to measure that shift honestly.
            Our rules are simple: read only what is public, explain every score,
            and never fake a number.
          </blockquote>
          <p className="mt-6 text-sm text-[#66666E] leading-relaxed max-w-xl">
            Rankly is built by Nyxen, an independent product studio, with its public
            launch on September 7, 2026. No committees, no roadmap theater. Just a
            rigorous tool engineered to measure website intelligence across SEO, AEO,
            and GEO.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────── 9–11. NYXEN — identity transition ─────────────── */

const NYXEN_PRODUCTS = [
  {
    n: "01",
    name: "Audify",
    desc: "AI audio, voice, and sound experiences.",
    href: "https://audify.nyxen.in",
  },
  {
    n: "02",
    name: "NyChat",
    desc: "A privacy-focused communication experience.",
    href: "https://nychat.nyxen.in",
  },
  {
    n: "03",
    name: "Venz AI",
    desc: "AI-powered tools and experiences.",
    href: "https://venzai.tech",
  },
];

function NyxenSection() {
  const reduce = useReducedMotion();
  // The dedicated Nyxen logo asset (public/branding/nyxen-logo.png).
  // Falls back to the by-Nyxen attribution mark until the file is added.
  const [logoSrc, setLogoSrc] = useState("/branding/nyxen-logo.png");
  const [invert, setInvert] = useState(false);
  return (
    <section aria-labelledby="nyxen-heading" className="border-b border-[#EFEFEA] bg-[#121214] text-white">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-20 sm:py-28">
        {/* Logo reveal: Rankly mark → thin spectral line → Nyxen logo */}
        <div className="flex flex-col items-center gap-7 text-center">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#8C8C94]">
            08 — The studio behind it
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoSrc}
            alt="Nyxen"
            width={280}
            height={84}
            onError={() => {
              // Dedicated asset missing → fall back to the attribution mark,
              // inverted so it reads on the dark surface.
              setLogoSrc("/branding/rankly-by-nyxen.png");
              setInvert(true);
            }}
            className={`h-[64px] sm:h-[84px] w-auto max-w-full object-contain object-center select-none ${invert ? "brightness-0 invert" : ""}`}
            draggable={false}
          />
          <span
            aria-hidden={invert /* fallback mark already contains the word */}
            className="font-mono text-xs sm:text-sm uppercase tracking-[0.6em] text-white/85 pl-[0.6em] -mt-2"
          >
            Nyxen
          </span>
          <span
            aria-hidden="true"
            className="block h-px w-40 max-w-full spectrum-line"
            style={{ opacity: reduce ? 0.6 : 0.9 }}
          />
          <h2 id="nyxen-heading" className="text-2xl sm:text-4xl font-light tracking-tight max-w-2xl text-balance">
            Rankly is one part of a larger{" "}
            <SpectralEnding>ecosystem.</SpectralEnding>
          </h2>
        </div>

        <div className="mt-14 max-w-2xl mx-auto text-center">
          <p className="text-sm sm:text-base text-[#B9B9B4] leading-relaxed">
            Nyxen is an independent product studio building focused digital
            products for the modern web — around AI, privacy, communication,
            and discovery.
          </p>
        </div>

        {/* Product rail — numbered list, expands on hover/focus */}
        <ul className="mt-14 max-w-2xl mx-auto border-t border-white/10">
          {NYXEN_PRODUCTS.map((p) => (
            <li key={p.name} className="border-b border-white/10 group">
              <a
                href={p.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-baseline gap-5 px-2 py-5 min-h-[64px] group focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50"
              >
                <span className="font-mono text-[10px] text-[#8C8C94] shrink-0">{p.n}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-light tracking-tight text-white group-hover:text-violet-300 transition-colors">
                    {p.name}
                  </span>
                  <span className="block text-xs text-[#8C8C94] mt-1 leading-relaxed">{p.desc}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#66666E] group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center font-mono text-[11px] text-[#8C8C94]">
          More at{" "}
          <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white transition-colors">
            nyxen.in
          </a>
        </p>
      </div>
    </section>
  );
}

/* ──────────────────────── 12. OFFICIAL LINKS ─────────────────────────── */

function OfficialLinks() {
  return (
    <section aria-label="Official links" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-12 flex flex-wrap items-center gap-x-8 gap-y-4">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          Official
        </span>
        {NYXEN_SOCIALS.map(({ href, label, Icon }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="inline-flex items-center gap-2 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors min-h-[44px]"
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label.replace("Nyxen on ", "")}
          </a>
        ))}
        <a
          href="https://www.producthunt.com/products/rankly"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Rankly on Product Hunt"
          className="inline-flex items-center gap-2 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors min-h-[44px]"
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          Product Hunt
        </a>
        <a
          href="https://nyxen.in"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors min-h-[44px]"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
          nyxen.in
        </a>
      </div>
    </section>
  );
}

/* ─────────────────────────── 13. THE CLOSE ───────────────────────────── */

function Close() {
  return (
    <section aria-labelledby="close-heading">
      <div className="mx-auto max-w-5xl px-5 sm:px-6 py-20 sm:py-28 text-center">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
          09 — The end, for now
        </span>
        <h2 id="close-heading" className="mt-6 text-3xl sm:text-5xl font-light tracking-tight leading-[1.15] text-balance">
          Building something?
          <span className="block">
            Let&apos;s <SpectralEnding>talk.</SpectralEnding>
          </span>
        </h2>
        <p className="mt-6 text-sm text-[#66666E] max-w-md mx-auto leading-relaxed">
          Questions about Rankly, feedback on a report, or something you&apos;re
          building — the inbox is open.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/contact"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] bg-[#121214] text-white px-7 text-xs font-medium hover:bg-black transition-colors"
          >
            Contact
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] border border-[#D4D4D0] bg-white px-7 text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
          >
            Try Rankly
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────── COMPOSITION ────────────────────────────── */

export function AboutExperience() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      <Hero />
      <main>
        <TheShift />
        <WhatIsRankly />
        <MentalModel />
        <WhyItMatters />
        <PillarSystem />
        <Pipeline />
        <Founder />
        <NyxenSection />
        <OfficialLinks />
        <div className="mx-auto max-w-5xl px-5 sm:px-6 my-10">
          <ResponsiveLeaderboardPair />
        </div>
        <Close />
      </main>
    </div>
  );
}
