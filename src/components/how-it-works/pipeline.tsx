"use client";

import React, { useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Globe,
  FileText,
  Search,
  MessageSquare,
  Bot,
  AlertCircle,
} from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { Reveal } from "@/components/ui/reveal";
import Link from "next/link";
import { ScoreExample } from "@/components/ui/score-example";

/**
 * Interactive analysis pipeline — the How It Works centerpiece.
 * Seven stages, activated by scroll position (or direct click); a sticky
 * panel mirrors the active stage's visualization on desktop. Mobile renders
 * each stage with its own inline compact visual.
 */

type StageId = "input" | "fetch" | "parse" | "analyze" | "score" | "explain" | "report";

const STAGES: { id: StageId; n: string; title: string; desc: string }[] = [
  { id: "input", n: "01", title: "Input", desc: "It starts with the website you submit." },
  { id: "fetch", n: "02", title: "Fetch", desc: "Read-only retrieval of public resources." },
  { id: "parse", n: "03", title: "Parse", desc: "Structure and metadata are identified." },
  { id: "analyze", n: "04", title: "Analyze", desc: "Three discovery layers are evaluated." },
  { id: "score", n: "05", title: "Score", desc: "Findings become structured insight." },
  { id: "explain", n: "06", title: "Explain", desc: "Every finding is put into context." },
  { id: "report", n: "07", title: "Report", desc: "Priorities, evidence, and next actions." },
];

/* ─────────────── Stage visuals ─────────────── */

function InputVisual() {
  const [validated, setValidated] = useState(false);
  return (
    <div className="space-y-3">
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block">
        Submitted URL
      </span>
      <div className="field-frame">
        <div className="flex items-center px-4 py-3 gap-3 bg-white">
          <Globe className="h-4 w-4 text-[#66666E]" aria-hidden="true" />
          <span className="font-mono text-sm text-[#121214]">example.com</span>
          {validated && <Check className="h-4 w-4 text-emerald-700 ml-auto" strokeWidth={2.5} aria-hidden="true" />}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setValidated(true)}
        className="text-xs font-mono text-[#66666E] hover:text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] cursor-pointer"
      >
        {validated ? "https://example.com — safe to analyze ✓" : "Simulate validation"}
      </button>
    </div>
  );
}

const RESOURCES = [
  { name: "HTML", note: "The rendered document — parsed, never executed." },
  { name: "robots.txt", note: "Crawl directives respected before anything is fetched." },
  { name: "sitemap.xml", note: "Declared structure used for context, not bulk crawling." },
];

function FetchVisual() {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block mb-3">
        Retrieved resources
      </span>
      {RESOURCES.map((r) => (
        <button
          key={r.name}
          type="button"
          onMouseEnter={() => setActive(r.name)}
          onFocus={() => setActive(r.name)}
          onClick={() => setActive(r.name)}
          className={`w-full flex items-center justify-between border px-4 py-3 min-h-[48px] text-left transition-colors cursor-pointer ${
            active === r.name ? "border-[#121214] bg-[#FCFCFB]" : "border-[#EFEFEA] bg-white"
          }`}
        >
          <span className="font-mono text-xs font-medium text-[#121214]">{r.name}</span>
          <FileText className="h-3.5 w-3.5 text-[#B9B9B4]" aria-hidden="true" />
        </button>
      ))}
      <p className="min-h-[36px] pt-1 text-xs text-[#66666E] leading-relaxed" aria-live="polite">
        {active ? RESOURCES.find((r) => r.name === active)?.note : "Hover a resource to see what Rankly does with it."}
      </p>
    </div>
  );
}

const PARSE_CHIPS = ["Title", "H1", "H2", "Metadata", "Links", "Schema", "Images", "Content"];

function ParseVisual() {
  const reduce = useReducedMotion();
  return (
    <div>
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block mb-4">
        Identified structure
      </span>
      <div className="flex flex-wrap gap-2">
        {PARSE_CHIPS.map((chip, i) => (
          <motion.span
            key={chip}
            initial={reduce ? false : { opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: i * 0.09 }}
            className="px-3 py-1.5 border border-[#EFEFEA] bg-[#FCFCFA] font-mono text-[11px] text-[#121214]"
          >
            {chip}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

const ANALYZE_LAYERS = [
  { id: "SEO", Icon: Search, text: "Protocol health, response timing, canonical tags, robots directives, metadata compliance, heading hierarchy." },
  { id: "AEO", Icon: MessageSquare, text: "Question-shaped headings, focused sections, content clarity, phrasing a system can lift verbatim." },
  { id: "GEO", Icon: Bot, text: "JSON-LD schema coverage, entity clarity across titles and copy, context signals for summarization." },
];

function AnalyzeVisual() {
  const [layer, setLayer] = useState("SEO");
  const current = ANALYZE_LAYERS.find((l) => l.id === layer)!;
  return (
    <div>
      <div role="tablist" aria-label="Discovery layers" className="flex gap-2 mb-5">
        {ANALYZE_LAYERS.map((l) => (
          <button
            key={l.id}
            role="tab"
            aria-selected={layer === l.id}
            onClick={() => setLayer(l.id)}
            className={`flex items-center gap-1.5 px-3 py-2 border text-xs font-mono transition-colors cursor-pointer ${
              layer === l.id ? "border-[#121214] bg-[#121214] text-white" : "border-[#EFEFEA] bg-white text-[#66666E] hover:border-[#C9C9C4]"
            }`}
          >
            <l.Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {l.id}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={layer}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="text-xs text-[#66666E] leading-relaxed max-w-sm min-h-[54px]"
        >
          {current.text}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

function ExplainVisual() {
  return (
    <div className="border-l-2 border-rose-500 pl-4 space-y-4">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-rose-700">Finding</span>
        <p className="text-sm font-medium text-[#121214] mt-0.5">Missing structured data</p>
      </div>
      {[
        ["Why it matters", "Systems looking for entities and answers can't confirm what this page is about."],
        ["How it affects visibility", "Weakened generative and answer readiness — the weakest of the three layers here."],
        ["What to do next", "Add JSON-LD matching the page type, starting with Organization and WebSite."],
      ].map(([k, v]) => (
        <div key={k}>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#121214] block">{k}</span>
          <p className="text-xs text-[#66666E] mt-0.5 leading-relaxed max-w-md">{v}</p>
        </div>
      ))}
    </div>
  );
}

function ReportVisual() {
  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between border-b border-[#EFEFEA] pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block">Overall visibility</span>
          <span className="font-mono text-4xl font-light text-[#121214]">87<span className="text-sm text-[#8C8C94]">/100</span></span>
        </div>
        <div className="text-right font-mono text-xs space-y-0.5">
          <div><span className="text-rose-600 font-bold">2</span> <span className="text-[#8C8C94]">critical</span></div>
          <div><span className="text-amber-600 font-bold">3</span> <span className="text-[#8C8C94]">warnings</span></div>
          <div><span className="text-emerald-700 font-bold">18</span> <span className="text-[#8C8C94]">passed</span></div>
        </div>
      </div>
      {[
        ["Search · SEO", 92],
        ["Answers · AEO", 84],
        ["Generative · GEO", 81],
      ].map(([label, v]) => (
        <div key={String(label)}>
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E]">{label}</span>
            <span className="font-mono text-sm font-semibold text-[#121214]">{v}</span>
          </div>
          <div className="h-[5px] bg-[#EFEFEA] overflow-hidden" aria-hidden="true">
            <div className="h-full bg-[#121214]" style={{ width: `${v}%` }} />
          </div>
        </div>
      ))}
      <AlertCircle className="hidden" aria-hidden="true" />
    </div>
  );
}

/* ─────────────── Section ─────────────── */

export function AnalysisPipeline() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<StageId>("input");
  const activeIndex = STAGES.findIndex((s) => s.id === active);

  return (
    <section className="py-16 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="max-w-2xl mb-14">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Interactive pipeline
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
              Inside the <SpectralEnding>engine.</SpectralEnding>
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed">
              Seven stages between submitting a website and receiving your report. Scroll
              through them — or jump directly to any stage.
            </p>
          </div>
        </Reveal>

        {/* Desktop: sticky stage nav + mirrored visualization */}
        <div className="hidden lg:grid lg:grid-cols-[260px_1fr] gap-14 items-start" ref={ref}>
          <div className="sticky top-24 space-y-1">
            {STAGES.map((s, i) => {
              const isActive = active === s.id;
              const isDone = activeIndex > i;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setActive(s.id);
                    document.getElementById(`stage-${s.id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
                  }}
                  aria-current={isActive ? "step" : undefined}
                  className={`w-full text-left px-3 py-2.5 border-l-2 transition-all cursor-pointer ${
                    isActive
                      ? "border-[#121214] bg-[#F4F4F0]"
                      : isDone
                        ? "border-emerald-600/60 text-[#66666E] hover:border-[#121214]"
                        : "border-transparent text-[#B9B9B4] hover:border-[#D4D4D0] hover:text-[#66666E]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={`font-mono text-[10px] ${isActive ? "text-[#121214] font-bold" : ""}`}>
                      {s.n}
                    </span>
                    <span className={`text-xs ${isActive ? "font-semibold text-[#121214]" : ""}`}>{s.title}</span>
                    {isDone && <Check className="h-3 w-3 ml-auto text-emerald-700" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}

            {/* Mirrored visualization */}
            <div className="mt-8 border border-[#EFEFEA] bg-white p-5 relative overflow-hidden min-h-[240px]">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="pt-1"
                >
                  {active === "input" && <InputVisual />}
                  {active === "fetch" && <FetchVisual />}
                  {active === "parse" && <ParseVisual />}
                  {active === "analyze" && <AnalyzeVisual />}
                  {active === "score" && <ScoreExample />}
                  {active === "explain" && <ExplainVisual />}
                  {active === "report" && <ReportVisual />}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Scrolling stage narratives */}
          <div className="space-y-[40vh] pb-[20vh]">
            {STAGES.map((s) => (
              <motion.div
                key={s.id}
                id={`stage-${s.id}`}
                onViewportEnter={() => setActive(s.id)}
                viewport={{ margin: "-45% 0px -45% 0px" }}
                className="min-h-[200px]"
              >
                <span className="font-mono text-xs text-[#B9B9B4]">{s.n}</span>
                <h3 className="mt-1 text-xl font-light text-[#121214]">{s.title}</h3>
                <p className="mt-2 text-sm text-[#66666E] leading-relaxed max-w-md">{s.desc}</p>
                {/* mobile inline visual */}
                <div className="lg:hidden mt-5 border border-[#EFEFEA] bg-white p-5">
                  {s.id === "input" && <InputVisual />}
                  {s.id === "fetch" && <FetchVisual />}
                  {s.id === "parse" && <ParseVisual />}
                  {s.id === "analyze" && <AnalyzeVisual />}
                  {s.id === "score" && <ScoreExample />}
                  {s.id === "explain" && <ExplainVisual />}
                  {s.id === "report" && <ReportVisual />}
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Mobile: sequential stages */}
        <div className="lg:hidden space-y-12">
          {STAGES.map((s, i) => (
            <Reveal key={s.id}>
              <div className="flex gap-5">
                <div className="flex flex-col items-center">
                  <span className="font-mono text-[11px] text-violet-700 font-semibold">{s.n}</span>
                  {i < STAGES.length - 1 && <SpectralFlowLineVertical />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-widest text-[#121214]">{s.title}</h3>
                  <p className="mt-1.5 text-xs text-[#66666E] leading-relaxed">{s.desc}</p>
                  <div className="mt-4 border border-[#EFEFEA] bg-white p-4">
                    {s.id === "input" && <InputVisual />}
                    {s.id === "fetch" && <FetchVisual />}
                    {s.id === "parse" && <ParseVisual />}
                    {s.id === "analyze" && <AnalyzeVisual />}
                    {s.id === "score" && <ScoreExample />}
                    {s.id === "explain" && <ExplainVisual />}
                    {s.id === "report" && <ReportVisual />}
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function SpectralFlowLineVertical() {
  const reduce = useReducedMotion();
  if (reduce) return <span aria-hidden="true" className="block w-px h-10 bg-[#E7E7E2] ml-[7px]" />;
  return (
    <span aria-hidden="true" className="relative block w-px h-10 bg-[#E7E7E2] ml-[7px] overflow-hidden my-2">
      <motion.span
        className="absolute left-0 right-0 h-3 bg-gradient-to-b from-blue-500 via-violet-500 to-pink-500"
        animate={{ y: [-12, 40] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
      />
    </span>
  );
}

/* Re-export for the closing CTA */
export function NextStepsCTA() {
  return (
    <section className="py-16 sm:py-24 border-t border-[#EFEFEA] bg-white text-center">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <h2 className="text-3xl sm:text-5xl font-light tracking-tight leading-tight">
            From website to <SpectralEnding>action.</SpectralEnding>
          </h2>
          <Link
            href="/"
            className="group mt-8 inline-flex items-center gap-1.5 bg-[#121214] text-white px-6 py-3 min-h-[46px] text-xs font-medium hover:bg-black transition-colors"
          >
            <span>Analyze your website</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
