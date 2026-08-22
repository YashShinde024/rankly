import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { SpectralEnding } from "@/components/ui/spectral-ending";

/**
 * Landing narrative sections: The Problem → The Rankly Model →
 * What You Get → Trust & Transparency.
 * Editorial typography-first layout; spectral accents used sparingly.
 */

/* ────────────────────────── THE PROBLEM ────────────────────────── */

const SURFACES = [
  {
    k: "Search",
    text: "Search engines evaluate technical health, metadata compliance, and content structure — signals that decide whether you rank at all.",
  },
  {
    k: "Answers",
    text: "Answer engines extract rather than browse. If your content isn't structured into clear, quotable answers, you're invisible to them.",
  },
  {
    k: "Generative AI",
    text: "AI systems need entities, context, and trustworthy signals to understand who you are and when to cite you.",
  },
];

export function ProblemSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              The problem
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
              Search is no longer the only place your website needs to be{" "}
              <SpectralEnding>understood.</SpectralEnding>
            </h2>
          </div>

          <div className="lg:col-span-7 lg:pt-9">
            <div className="border-t border-[#EFEFEA]">
              {SURFACES.map((s) => (
                <div
                  key={s.k}
                  className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 sm:gap-8 py-6 border-b border-[#EFEFEA]"
                >
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#121214] pt-0.5">
                    {s.k}
                  </span>
                  <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── THE RANKLY MODEL ─────────────────────── */

const MODEL_LAYERS = [
  {
    tag: "SEO",
    title: "Search",
    desc: "Technical health, metadata, content structure, and crawl-time discoverability.",
  },
  {
    tag: "AEO",
    title: "Answers",
    desc: "Answer-ready content, question coverage, clarity, and structured information.",
  },
  {
    tag: "GEO",
    title: "Generative AI",
    desc: "Entity signals, AI-readable context, and generative discoverability.",
  },
];

export function ModelSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-24 sm:py-32 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            The Rankly model
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight">
            Three layers of visibility,{" "}
            <SpectralEnding>one report.</SpectralEnding>
          </h2>
        </div>

        {/* Horizontal progression on desktop, vertical flow on mobile */}
        <div className="mt-16 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] gap-y-10 md:gap-x-0 items-stretch">
          {MODEL_LAYERS.map((layer, i) => (
            <React.Fragment key={layer.tag}>
              {i > 0 && (
                <>
                  {/* connector — thin line with a small spectral node (desktop) */}
                  <div
                    aria-hidden="true"
                    className="hidden md:relative md:flex md:items-center px-1 self-center"
                  >
                    <span className="h-px w-full min-w-[40px] bg-[#E7E7E2]" />
                    <span className="absolute left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full spectrum-line" />
                  </div>
                  {/* mobile connector */}
                  <div aria-hidden="true" className="md:hidden flex items-center gap-3 py-1 pl-1">
                    <span className="h-px flex-1 bg-[#E7E7E2]" />
                    <span className="spectral-dot !h-1 !w-1" />
                    <ArrowRight className="h-3 w-3 text-[#B9B9B4]" />
                  </div>
                </>
              )}
              <Reveal>
                <article className="h-full border-l-2 border-[#121214] pl-5 pr-2 py-1">
                  <div className="flex items-center gap-2">
                    <span className="spectral-dot" aria-hidden="true" />
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
                      {layer.tag}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-lg font-light text-[#121214]">{layer.title}</h3>
                  <p className="mt-2 text-xs text-[#66666E] leading-relaxed max-w-xs">
                    {layer.desc}
                  </p>
                </article>
              </Reveal>
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── WHAT YOU GET ────────────────────────── */

const OUTCOMES = [
  {
    k: "See the gaps",
    text: "Find the technical and content signals holding visibility back — each one traced to a specific, verifiable finding.",
  },
  {
    k: "Understand priority",
    text: "Know which issues matter first. Findings arrive ranked by severity, so effort goes where visibility actually moves.",
  },
  {
    k: "Prepare for AI search",
    text: "Understand how clearly your website communicates with modern answer and generative systems — before they decide how to represent you.",
  },
];

export function OutcomesSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
          What you get
        </span>
        <div className="mt-12 border-t border-[#EFEFEA]">
          {OUTCOMES.map((o) => (
            <Reveal key={o.k}>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-8 py-10 border-b border-[#EFEFEA]">
                <h3 className="sm:col-span-5 text-xl sm:text-2xl font-light tracking-tight text-[#121214]">
                  {o.k}
                </h3>
                <p className="sm:col-span-7 text-sm text-[#66666E] leading-relaxed sm:pt-1.5 max-w-xl">
                  {o.text}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────── TRUST & TRANSPARENCY ─────────────────── */

export function TrustSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-20 sm:py-24 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-3xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            Trust &amp; transparency
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
            Clear scoring. Explainable findings.{" "}
            <SpectralEnding>No mystery grades.</SpectralEnding>
          </h2>
          <p className="mt-5 text-sm text-[#66666E] leading-relaxed max-w-2xl">
            Every Rankly score is derived from actual detected signals — status codes,
            metadata, structure, and content findings you can open and inspect. Nothing is
            inferred behind a curtain, and a good score is earned check by check, not given
            as a rounded-up estimate. Where an AI layer helps, it explains and prioritizes
            the verified findings — it never fabricates them.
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
