"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  ShieldCheck,
  Database,
  RefreshCw,
} from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { Reveal } from "@/components/ui/reveal";

/**
 * FOLLOW THE AUDIT — the How It Works centerpiece.
 *
 * Mirrors the REAL Rankly backend order:
 *   URL → recent-report check (Firestore cooldown) → public fetch →
 *   deterministic analysis → scoring → AI interpretation → save + verify → report.
 * The reuse check deliberately appears BEFORE fetch/Gemini because that is the
 * order the server executes (`POST /api/audit`, section 4d). AI is presented
 * strictly as an interpretation layer over deterministic results.
 */

type StageId =
  | "url"
  | "reuse"
  | "fetch"
  | "signals"
  | "score"
  | "ai"
  | "save"
  | "report";

interface Stage {
  id: StageId;
  n: string;
  label: string;
  oneLiner: string;
  detail: string;
}

const STAGES: Stage[] = [
  {
    id: "url",
    n: "01",
    label: "URL",
    oneLiner: "It starts with the public website URL you submit.",
    detail:
      "Rankly normalizes the address to https, validates the hostname, and rejects unsafe targets before anything else runs.",
  },
  {
    id: "reuse",
    n: "02",
    label: "Recent report check",
    oneLiner:
      "Before any expensive work, Rankly checks whether this domain already has a valid recent report.",
    detail:
      "If a report exists inside the reuse window, it opens immediately — no website crawl, no AI call, no duplicate audit.",
  },
  {
    id: "fetch",
    n: "03",
    label: "Public fetch",
    oneLiner: "Only public website resources are inspected — read-only.",
    detail:
      "HTML document, HTTP response headers, robots.txt and sitemap.xml. No credentials, no login, nothing injected into your site.",
  },
  {
    id: "signals",
    n: "04",
    label: "Signal analysis",
    oneLiner: "Deterministic checks examine real, measured signals.",
    detail:
      "Structure, metadata, links, directives and delivery are evaluated by fixed rules. Every check records what it observed.",
  },
  {
    id: "score",
    n: "05",
    label: "Scoring",
    oneLiner: "Verified findings become weighted deductions — never opinions.",
    detail:
      "Defined scoring logic converts each finding into point impacts across three pillars: SEO, AEO and GEO.",
  },
  {
    id: "ai",
    n: "06",
    label: "AI interpretation",
    oneLiner: "The AI layer explains the results — it does not create them.",
    detail:
      "Scores come from the deterministic engine. AI arranges those verified findings into priorities, context and recommended actions.",
  },
  {
    id: "save",
    n: "07",
    label: "Save + verify",
    oneLiner: "Your report is saved and verified before Rankly opens it.",
    detail:
      "The finished report is written to Rankly's persistent storage, read back, and confirmed intact before success is returned.",
  },
  {
    id: "report",
    n: "08",
    label: "Report",
    oneLiner: "One structured report: scores, evidence, priorities, actions.",
    detail:
      "Every finding stays inspectable — what was measured, why it matters, and the fix — so the score is never a black box.",
  },
];

/* ─────────────────── Step 01 — URL ─────────────────── */

function UrlVisual() {
  const [normalized, setNormalized] = useState(false);
  return (
    <div className="space-y-2.5" aria-live="polite">
      <span className="block font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
        Submitted
      </span>
      <div className="flex items-center gap-3 border border-[#EFEFEA] bg-white px-4 py-3">
        <Globe className="h-4 w-4 shrink-0 text-[#66666E]" aria-hidden="true" />
        <span className="font-mono text-sm text-[#121214] truncate">example.com</span>
      </div>
      <div
        className={`flex items-center gap-3 border px-4 py-3 transition-colors ${
          normalized ? "border-[#121214] bg-[#FCFCFB]" : "border-dashed border-[#E7E7E2] bg-white opacity-50"
        }`}
      >
        <Lock className="h-4 w-4 shrink-0 text-[#66666E]" aria-hidden="true" />
        <span className="font-mono text-sm text-[#121214] truncate">https://example.com</span>
        {normalized && (
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-emerald-700">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            Hostname valid
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => setNormalized((v) => !v)}
        aria-pressed={normalized}
        className="text-xs font-mono text-[#66666E] hover:text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] cursor-pointer"
      >
        {normalized ? "Reset" : "Simulate normalization"}
      </button>
    </div>
  );
}

/* ────────────── Step 02 — Recent report check ────────────── */

function ReuseVisual() {
  return (
    <div className="space-y-3">
      <div className="border border-[#EFEFEA] bg-white px-4 py-3 font-mono text-xs">
        <span className="mr-3 text-[#8C8C94] uppercase tracking-wider">Domain</span>
        <span className="font-medium text-[#121214]">example.com</span>
      </div>

      {/* Found path — highlighted */}
      <div className="relative border border-[#121214]/25 bg-[#FCFCFB] p-4 space-y-2">
        <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-90" />
        <div className="flex items-center justify-between gap-3 font-mono text-xs">
          <span className="uppercase tracking-wider text-[#66666E]">Recent report</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
            Found
          </span>
        </div>
        <p className="text-xs text-[#121214] leading-relaxed">
          Existing report opens instantly —{" "}
          <span className="font-mono text-[11px]">no crawl · no AI call · no duplicate audit</span>.
        </p>
      </div>

      {/* Not-found path */}
      <div className="flex items-center justify-between gap-3 border border-dashed border-[#E7E7E2] bg-white px-4 py-3">
        <p className="text-xs text-[#66666E] leading-relaxed">
          No valid recent report? Analysis continues below.
        </p>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#B9B9B4]" aria-hidden="true" />
      </div>
    </div>
  );
}

/* ─────────────────── Step 03 — Public fetch ─────────────────── */

const RESOURCES: { name: string; note: string }[] = [
  { name: "HTML", note: "The served document — parsed, never executed." },
  { name: "HTTP headers", note: "Response codes, caching and security headers as delivered." },
  { name: "robots.txt", note: "Crawl directives respected before anything else is fetched." },
  { name: "sitemap.xml", note: "Declared structure used for context — not bulk-crawled." },
];

function FetchVisual() {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <div className="space-y-1.5" role="group" aria-label="Retrieved public resources">
        {RESOURCES.map((r) => (
          <button
            key={r.name}
            type="button"
            onMouseEnter={() => setActive(r.name)}
            onFocus={() => setActive(r.name)}
            onClick={() => setActive(active === r.name ? null : r.name)}
            className={`w-full flex items-center justify-between border px-4 py-2.5 min-h-[44px] text-left transition-colors cursor-pointer ${
              active === r.name ? "border-[#121214] bg-[#FCFCFB]" : "border-[#EFEFEA] bg-white hover:border-[#C9C9C4]"
            }`}
          >
            <span className="font-mono text-xs font-medium text-[#121214]">{r.name}</span>
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#B9B9B4]" aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="min-h-[36px] pt-1 text-xs text-[#66666E] leading-relaxed" aria-live="polite">
        {active ? RESOURCES.find((r) => r.name === active)?.note : "Hover or tap a resource to see how it is used."}
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 font-mono text-[10px] uppercase tracking-wider text-[#8C8C94]">
        {["No credentials", "No login", "No injected code", "Read-only"].map((g) => (
          <li key={g} className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-emerald-700" aria-hidden="true" />
            {g}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─────────────────── Step 04 — Signal analysis ─────────────────── */

const SIGNALS: { label: string; checks: string; why: string }[] = [
  { label: "Metadata", checks: "Title and meta description — presence, length, duplication.", why: "The first thing search systems read about every page." },
  { label: "Headings", checks: "H1–H4 hierarchy, question-shaped headings, section focus.", why: "Structure helps readers and lets answer engines lift clean passages." },
  { label: "Canonical", checks: "Canonical tag declared and self-consistent.", why: "Prevents duplicate versions of a page competing with each other." },
  { label: "Structured data", checks: "JSON-LD types such as Organization, WebSite, FAQ.", why: "Confirms entities so generative systems can cite you accurately." },
  { label: "Open Graph", checks: "og:title, og:description, og:image coverage.", why: "Controls how pages preview when shared anywhere." },
  { label: "Twitter cards", checks: "twitter:card and related summary tags.", why: "Keeps previews correct where links are most often posted." },
  { label: "Links", checks: "Internal link paths, external references, dead ends.", why: "Defines how authority flows and how deeply crawlers reach." },
  { label: "Images", checks: "Alt text coverage and declared dimensions.", why: "Accessibility, image search, and layout stability." },
  { label: "Robots", checks: "robots.txt plus meta robots directives.", why: "Decides what engines are allowed to crawl and index." },
  { label: "Sitemap", checks: "sitemap.xml present, valid, reachable.", why: "Helps engines discover every page you want found." },
  { label: "HTTPS", checks: "Protocol and encryption status of the final URL.", why: "The trust baseline every modern system expects." },
  { label: "Performance", checks: "Server response time and payload size.", why: "Slow responses limit how much crawlers will read." },
];

function SignalsVisual() {
  const [open, setOpen] = useState<string | null>(null);
  const current = SIGNALS.find((s) => s.label === open);
  return (
    <div>
      <div role="group" aria-label="Signal categories" className="flex flex-wrap gap-1.5">
        {SIGNALS.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={open === s.label}
            onClick={() => setOpen(open === s.label ? null : s.label)}
            className={`border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
              open === s.label
                ? "border-[#121214] bg-[#121214] text-white"
                : "border-[#EFEFEA] bg-[#FCFCFA] text-[#66666E] hover:border-[#C9C9C4]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="mt-3 min-h-[76px] border-l-2 border-[#121214] pl-3.5" aria-live="polite">
        {current ? (
          <>
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">
              What Rankly checks
            </span>
            <p className="text-xs text-[#121214] leading-relaxed mt-0.5">{current.checks}</p>
            <span className="block mt-2 font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">
              Why it matters
            </span>
            <p className="text-xs text-[#66666E] leading-relaxed mt-0.5">{current.why}</p>
          </>
        ) : (
          <p className="text-xs text-[#8C8C94] italic pt-1">
            Select a category to see what is checked and why it matters.
          </p>
        )}
      </div>
    </div>
  );
}

/* ─────────────────── Step 05 — Scoring ─────────────────── */

const PILLARS = [
  { label: "SEO", value: 88 },
  { label: "AEO", value: 79 },
  { label: "GEO", value: 85 },
];

/**
 * Illustrative composition using Rankly's real scoring shape: findings →
 * weighted deductions → pillar scores → overall. Sample values only.
 */
function ScoringVisual() {
  return (
    <div className="space-y-4" aria-label="Illustrative scoring flow">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px]">
        <span className="text-[#8C8C94]">23 findings</span>
        <ArrowRight className="h-3 w-3 text-[#C9C9C4]" aria-hidden="true" />
        {[
          ["−2", "warning"],
          ["−5", "warning"],
          ["−9", "critical"],
        ].map(([d, kind]) => (
          <span
            key={d}
            className={`border px-1.5 py-0.5 ${
              kind === "critical"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            {d} pts
          </span>
        ))}
      </div>

      <div aria-hidden="true" className="h-px w-full spectrum-line opacity-60" />

      <dl className="grid grid-cols-3 gap-4">
        {PILLARS.map((p) => (
          <div key={p.label} className="min-w-0">
            <dd className="font-mono text-xl font-light text-[#121214] tabular-nums">{p.value}</dd>
            <dt className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#8C8C94]">{p.label}</dt>
            <div className="mt-1.5 h-[3px] w-full bg-[#EFEFEA]" aria-hidden="true">
              <div className="h-full bg-[#121214]" style={{ width: `${p.value}%` }} />
            </div>
          </div>
        ))}
      </dl>

      <p className="text-xs text-[#66666E] leading-relaxed">
        Pillars combine into one result:{" "}
        <span className="font-mono text-sm font-semibold text-[#121214]">84 / 100</span>{" "}
        <span className="text-[#8C8C94]">— produced entirely by deterministic logic.</span>
      </p>
    </div>
  );
}

/* ─────────────────── Step 06 — AI interpretation ─────────────────── */

function AiVisual() {
  return (
    <div className="space-y-3">
      {/* Source layer */}
      <div className="border border-[#121214] bg-white p-4">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#121214] font-semibold">
          Deterministic engine
        </span>
        <p className="mt-1.5 text-xs text-[#66666E] leading-relaxed">
          Produces every verified finding and every score. Fixed rules, reproducible results.
        </p>
      </div>

      <div className="flex items-center gap-2 pl-6" aria-hidden="true">
        <span className="h-px w-8 spectrum-line" />
        <ArrowDownGlyph />
      </div>

      {/* Interpretation layer */}
      <div className="border border-violet-200 bg-violet-50/40 p-4">
        <span className="font-mono text-[10px] uppercase tracking-widest text-violet-900">
          AI layer — interpretation only
        </span>
        <p className="mt-1.5 text-xs text-[#66666E] leading-relaxed">
          Explains and prioritizes the findings that already exist.
        </p>
      </div>

      <div className="pt-1">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-rose-800 mb-1.5">
          The AI layer never:
        </span>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-[#8C8C94]">
          {["crawl the site", "create the score", "invent findings", "replace checks"].map((t) => (
            <li key={t}>✕ {t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ArrowDownGlyph() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 text-[#8C8C94]" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M6 1v10M2.5 7.5 6 11l3.5-3.5" strokeLinecap="square" />
    </svg>
  );
}

/* ─────────────────── Step 07 — Save + verify ─────────────────── */

function SaveVisual() {
  return (
    <ol className="space-y-0" aria-label="Save and verify sequence">
      {[
        { Icon: FileText, t: "Report completed", d: "All checks, scores and interpretation assembled." },
        { Icon: Database, t: "Saved to persistent storage", d: "Written durably — not held in memory." },
        { Icon: RefreshCw, t: "Read back and verified", d: "Rankly reloads the saved report and confirms it is intact." },
        { Icon: Check, t: "Success returned", d: "Only then does your report open.", last: true },
      ].map(({ Icon, t, d, last }) => (
        <li key={t} className="relative flex gap-3.5 pb-4 last:pb-0">
          {!last && <span aria-hidden="true" className="absolute left-[9px] top-5 bottom-0 w-px bg-[#E7E7E2]" />}
          <span className="relative z-10 mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center border border-[#E7E7E2] bg-white">
            <Icon className="h-2.5 w-2.5 text-[#66666E]" strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block font-mono text-xs font-medium text-[#121214]">{t}</span>
            <span className="block text-xs text-[#8C8C94] mt-0.5">{d}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ─────────────────── Step 08 — Report ─────────────────── */

function ReportStageVisual() {
  return (
    <div className="border border-[#EFEFEA] bg-white">
      <span aria-hidden="true" className="block h-[2px] w-full spectrum-line opacity-70" />
      <div className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
              Visibility
            </span>
            <span className="font-mono text-4xl font-light tracking-tight text-[#121214] tabular-nums leading-none">
              84<span className="text-xs text-[#8C8C94] font-normal">/100</span>
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] text-right">
            Analyzed<br />Aug 24, 2026
          </span>
        </div>

        <dl className="grid grid-cols-3 gap-4">
          {PILLARS.map((p) => (
            <div key={p.label} className="min-w-0">
              <dd className="font-mono text-lg font-light text-[#121214] tabular-nums">{p.value}</dd>
              <dt className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[#8C8C94]">{p.label}</dt>
            </div>
          ))}
        </dl>

        <div className="border-t border-[#EFEFEA] pt-3 space-y-2">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
            Top priorities
          </span>
          <div className="flex items-start gap-2 text-[11px] text-[#66666E]">
            <span className="mt-0.5 shrink-0 border border-rose-200 bg-rose-50 px-1 py-px font-mono text-[9px] uppercase text-rose-700">
              Critical
            </span>
            <span className="leading-snug">Meta description missing on key templates</span>
          </div>
          <div className="flex items-start gap-2 text-[11px] text-[#66666E]">
            <span className="mt-0.5 shrink-0 border border-amber-200 bg-amber-50 px-1 py-px font-mono text-[9px] uppercase text-amber-800">
              High
            </span>
            <span className="leading-snug">FAQ structured data absent — limited answer coverage</span>
          </div>
        </div>

        <Link
          href="/audit/demo"
          className="group inline-flex items-center gap-1.5 border border-[#D4D4D0] bg-white px-4 py-2 min-h-[40px] text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
        >
          <span>View report</span>
          <ExternalLink className="h-3 w-3 transition-transform group-hover:-translate-y-px" aria-hidden="true" />
        </Link>
        <p className="text-[10px] font-mono text-[#B9B9B4]">Illustrative example — opens a public demo report.</p>
      </div>
    </div>
  );
}

const VISUALS: Record<StageId, React.ReactNode> = {
  url: <UrlVisual />,
  reuse: <ReuseVisual />,
  fetch: <FetchVisual />,
  signals: <SignalsVisual />,
  score: <ScoringVisual />,
  ai: <AiVisual />,
  save: <SaveVisual />,
  report: <ReportStageVisual />,
};

/* ─────────────────── Section ─────────────────── */

export function FollowTheAuditPipeline() {
  const reduce = useReducedMotion();
  const [activeId, setActiveId] = useState<StageId>("url");
  const [mobileOpenId, setMobileOpenId] = useState<StageId | null>("url");

  const activeIndex = STAGES.findIndex((s) => s.id === activeId);
  const active = STAGES[activeIndex];
  const progressPct = (activeIndex / (STAGES.length - 1)) * 100;

  return (
    <section id="pipeline" className="scroll-mt-16 border-b border-[#EFEFEA] py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <Reveal>
          <div className="max-w-2xl mb-10 sm:mb-14">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Follow the audit
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
              Every stage between your URL and your <SpectralEnding>report.</SpectralEnding>
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed">
              This is the actual order Rankly runs in — including the check that can skip the
              whole analysis. Select any stage.
            </p>
          </div>
        </Reveal>

        {/* ── DESKTOP: node rail + detail panel ── */}
        <div className="hidden lg:block" aria-label="Audit pipeline stages">
          <div className="relative px-[18px]">
            {/* base connector + progress overlay + signal */}
            <span aria-hidden="true" className="absolute top-[15px] left-[18px] right-[18px] h-px bg-[#E7E7E2]" />
            <motion.span
              aria-hidden="true"
              className="absolute top-[15px] left-[18px] h-px spectrum-line origin-left max-w-[calc(100%-36px)]"
              animate={{ width: `${progressPct}%` }}
              transition={{ type: "spring", stiffness: 130, damping: 22 }}
              style={{ maxWidth: "calc(100% - 36px)" }}
            />
            <span
              aria-hidden="true"
              className="absolute top-[11.5px] left-[18px] right-[18px]"
            >
              {/* Signal marker — travels to the active stage; static under reduced motion. */}
              {reduce ? (
                <span
                  className="absolute top-0 h-[7px] w-[7px] -translate-y-0 rounded-full spectrum-line"
                  style={{ left: `calc(${progressPct}% - 3px)` }}
                />
              ) : (
                <motion.span
                  className="absolute top-0 h-[7px] w-[7px] rounded-full spectrum-line"
                  animate={{ left: `calc(${progressPct}% - 3px)` }}
                  transition={{ type: "spring", stiffness: 130, damping: 22 }}
                >
                  <motion.span
                    className="absolute inset-[-2px] rounded-full border border-violet-400"
                    animate={{ scale: [1, 1.7, 1], opacity: [0.7, 0, 0.7] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
                  />
                </motion.span>
              )}
            </span>

            <ol className="relative flex items-start">
              {STAGES.map((s, i) => {
                const isActive = activeId === s.id;
                const isDone = i < activeIndex;
                return (
                  <li key={s.id} className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveId(s.id)}
                      onMouseEnter={() => setActiveId(s.id)}
                      onFocus={() => setActiveId(s.id)}
                      aria-current={isActive ? "step" : undefined}
                      aria-controls="pipeline-detail"
                      className="group flex w-full flex-col items-center text-center outline-none cursor-pointer"
                    >
                      <span
                        className={`flex h-[31px] w-[31px] items-center justify-center border font-mono text-[10px] transition-colors duration-200 ${
                          isActive
                            ? "border-transparent spectrum-border p-[1.5px]"
                            : isDone
                              ? "border-[#121214] bg-[#121214] text-white"
                              : "border-[#E7E7E2] bg-white text-[#B9B9B4] group-hover:border-[#C9C9C4] group-hover:text-[#66666E]"
                        }`}
                      >
                        <span
                          className={`flex h-full w-full items-center justify-center ${
                            isActive ? "bg-[#121214] text-white" : ""
                          }`}
                        >
                          {isDone ? <Check className="h-3 w-3" strokeWidth={3} /> : s.n}
                        </span>
                      </span>
                      <span
                        className={`mt-2.5 block font-mono text-[10px] uppercase tracking-wider transition-colors ${
                          isActive ? "text-[#121214] font-semibold" : "text-[#9E9EA4] group-hover:text-[#66666E]"
                        }`}
                      >
                        {s.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Active stage detail */}
          <div
            id="pipeline-detail"
            role="tabpanel"
            aria-labelledby={`stage-tab-${active.id}`}
            className="mt-10 border border-[#EFEFEA] bg-[#FCFCFB]"
          >
            <span aria-hidden="true" className="block h-[2px] w-full spectrum-line opacity-70" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-[minmax(280px,340px)_1fr] gap-10 p-8"
              >
                <div>
                  <span className="font-mono text-xs text-[#B9B9B4]">{active.n}</span>
                  <h3
                    id={`stage-tab-${active.id}`}
                    className="mt-1 text-xl font-light tracking-tight text-[#121214]"
                  >
                    {active.label}
                  </h3>
                  <p className="mt-3 text-sm text-[#121214] leading-relaxed">{active.oneLiner}</p>
                  <p className="mt-2.5 text-xs text-[#66666E] leading-relaxed">{active.detail}</p>
                </div>
                <div className="min-w-0 border-l border-[#EFEFEA] pl-10">{VISUALS[active.id]}</div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* ── MOBILE: vertical expandable sequence ── */}
        <ol className="lg:hidden" aria-label="Audit pipeline stages">
          {STAGES.map((s, i) => {
            const open = mobileOpenId === s.id;
            return (
              <li key={s.id} className="relative flex gap-4 sm:gap-5">
                {/* connector spine */}
                {i < STAGES.length - 1 && (
                  <span aria-hidden="true" className="absolute left-[14px] top-[30px] bottom-0 w-px bg-[#E7E7E2]" />
                )}
                <div className="flex flex-col items-center pt-0.5">
                  <span
                    className={`flex h-[29px] w-[29px] shrink-0 items-center justify-center border font-mono text-[9px] ${
                      open
                        ? "border-transparent spectrum-border p-[1.5px]"
                        : "border-[#E7E7E2] bg-white text-[#9E9EA4]"
                    }`}
                    aria-hidden="true"
                  >
                    <span className={`flex h-full w-full items-center justify-center ${open ? "bg-[#121214] text-white" : ""}`}>
                      {s.n}
                    </span>
                  </span>
                </div>

                <div className="min-w-0 flex-1 pb-6">
                  <button
                    type="button"
                    id={`stage-tab-${s.id}`}
                    aria-expanded={open}
                    aria-controls={`stage-panel-${s.id}`}
                    onClick={() => setMobileOpenId(open ? null : s.id)}
                    className="flex w-full items-center justify-between gap-3 text-left cursor-pointer min-h-[32px]"
                  >
                    <span className={`text-sm font-medium ${open ? "text-[#121214]" : "text-[#3B3B40]"}`}>
                      {s.label}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#8C8C94] transition-transform ${open ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        id={`stage-panel-${s.id}`}
                        role="region"
                        aria-labelledby={`stage-tab-${s.id}`}
                        initial={reduce ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduce ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <div className="pt-2">
                          <p className="text-xs text-[#121214] leading-relaxed">{s.oneLiner}</p>
                          <p className="mt-1.5 text-xs text-[#66666E] leading-relaxed">{s.detail}</p>
                          <div className="mt-3 border border-[#EFEFEA] bg-white p-4">{VISUALS[s.id]}</div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ─────────────────── Security / trust ─────────────────── */

const DOES_NOT = [
  "No credentials — Rankly never asks for logins to your site.",
  "No website injection — your site is read, never modified.",
  "No user tracking — your visitors are never observed or profiled.",
  "No authenticated crawling — only publicly reachable resources.",
  "No modification of your website — every request is read-only.",
];

export function TrustSection() {
  return (
    <section aria-labelledby="trust-heading" className="border-b border-[#EFEFEA] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <Reveal>
          <div className="max-w-2xl mb-10">
            <h2 id="trust-heading" className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              What Rankly doesn&apos;t do
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-prose">
              The audit is strictly observational. These boundaries hold for every plan, every
              domain, every run.
            </p>
          </div>
          <ul className="divide-y divide-[#EFEFEA] border-y border-[#EFEFEA] max-w-3xl">
            {DOES_NOT.map((item) => (
              <li key={item} className="flex items-start gap-3 py-4">
                <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span className="text-sm text-[#3B3B40] leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

/* ─────────────────── Transparency ─────────────────── */

export function TransparencySection() {
  const chain = [
    { k: "Finding", v: "No FAQ structured data detected", mono: true },
    { k: "Deduction", v: "−8 pts · Generative readiness", tone: "amber" as const },
    { k: "Pillar score", v: "GEO 85 / 100", mono: true },
    { k: "Overall result", v: "84 / 100", strong: true },
  ];
  return (
    <section aria-labelledby="transparency-heading" className="border-b border-[#EFEFEA] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-start">
          <Reveal>
            <div>
              <h2
                id="transparency-heading"
                className="text-2xl sm:text-3xl font-light tracking-tight leading-tight"
              >
                Why the score is <SpectralEnding>explainable.</SpectralEnding>
              </h2>
              <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-prose">
                No score appears without a trail. Each finding carries a defined impact, each
                impact rolls up into a pillar, and pillars combine into the result — so any number
                in your report can be traced back to something that was actually measured.
              </p>
              <p className="mt-3 text-sm text-[#66666E] leading-relaxed max-w-prose">
                In your report, every finding stays inspectable: what was observed, why it matters,
                and the recommended fix.
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="border border-[#EFEFEA] bg-white" aria-label="Example scoring chain">
              <span aria-hidden="true" className="block h-[2px] w-full spectrum-line opacity-70" />
              <ol className="divide-y divide-[#EFEFEA]">
                {chain.map((c, i) => (
                  <li key={c.k} className="flex items-center justify-between gap-4 px-5 py-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">
                      {String(i + 1).padStart(2, "0")} {c.k}
                    </span>
                    <span className="flex items-center gap-3 min-w-0 text-right">
                      <span
                        className={`text-xs truncate ${
                          c.tone === "amber"
                            ? "border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] text-amber-800"
                            : c.strong
                              ? "font-mono text-sm font-semibold text-[#121214]"
                              : "font-mono text-[#121214]"
                        }`}
                      >
                        {c.v}
                      </span>
                      {i < chain.length - 1 && (
                        <ArrowDownGlyph />
                      )}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="border-t border-[#EFEFEA] bg-[#FCFCFA] px-5 py-3 text-[11px] font-mono text-[#8C8C94]">
                Illustrative example — real reports show every deduction individually.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── Reuse demonstration ─────────────────── */

export function ReuseDemoSection() {
  return (
    <section aria-labelledby="reuse-demo-heading" className="border-b border-[#EFEFEA] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <Reveal>
          <div className="max-w-2xl mb-10">
            <h2 id="reuse-demo-heading" className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Try the same domain again
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-prose">
              Submitting a domain that was analyzed recently doesn&apos;t start another audit.
              Rankly keeps the existing report while the domain is still inside the reuse window —
              no wasted crawl, no wasted AI call.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="max-w-md border border-[#EFEFEA] bg-white">
            <span aria-hidden="true" className="block h-[2px] w-full spectrum-line opacity-70" />
            <div className="p-5 space-y-3.5">
              <div className="flex items-center gap-3">
                <Globe className="h-4 w-4 text-[#66666E]" aria-hidden="true" />
                <span className="font-mono text-sm text-[#121214]">example.com</span>
              </div>
              <dl className="space-y-1.5 font-mono text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#8C8C94] uppercase tracking-wider text-[10px] pt-px">Last analyzed</dt>
                  <dd className="text-[#121214]">Aug 24, 2026</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#8C8C94] uppercase tracking-wider text-[10px] pt-px">Status</dt>
                  <dd className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    Existing report found
                  </dd>
                </div>
              </dl>
              <Link
                href="/audit/demo"
                aria-label="Open an example existing report (public demo — no analysis runs from this page)"
                className="group inline-flex w-full items-center justify-center gap-1.5 bg-[#121214] px-5 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors"
              >
                <span>Open existing report</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <p className="text-[10px] font-mono text-[#B9B9B4]">
                Explanatory example — opens a public demo report; no analysis runs from this page.
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ─────────────────── Final CTA ─────────────────── */

export function NextStepsCTA() {
  return (
    <section className="border-t border-[#EFEFEA] bg-white py-16 sm:py-20 text-center">
      <div className="mx-auto max-w-3xl px-5 sm:px-6">
        <Reveal>
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            Now see your own website
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
            One URL away from your own <SpectralEnding>visibility picture.</SpectralEnding>
          </h2>
          <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-lg mx-auto">
            Run the pipeline on your domain and get scores, evidence and priorities in minutes.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="group inline-flex items-center justify-center gap-1.5 bg-[#121214] text-white px-6 py-3 min-h-[46px] w-full sm:w-auto text-xs font-medium hover:bg-black transition-colors"
            >
              <span>Analyze your website</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              href="/resources"
              className="inline-flex items-center justify-center gap-1.5 border border-[#D4D4D0] bg-white text-[#121214] px-6 py-3 min-h-[46px] w-full sm:w-auto text-xs font-medium hover:border-[#B9B9B4] transition-colors"
            >
              Read the Resources
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
