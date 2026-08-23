"use client";

import React, { useRef } from "react";
import { motion, useScroll, useReducedMotion } from "framer-motion";
import { AuthReportPreview } from "@/components/auth/auth-report-preview";

const STEPS = [
  {
    n: "01",
    t: "Add your website",
    d: "Enter a public website. Rankly normalizes it and validates it is safe to analyze.",
  },
  {
    n: "02",
    t: "Rankly analyzes",
    d: "Deterministic checks examine real website signals — structure, metadata, content.",
  },
  {
    n: "03",
    t: "Get your report",
    d: "See scores, evidence, gaps, and priorities in one structured report.",
  },
];

/**
 * Scroll-driven product journey: the connector fills and each step activates
 * as the section progresses through the viewport. Static under reduced motion.
 */
export function HowItWorksSection() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.8", "end 0.55"],
  });
  const active = reduce ? STEPS.length : undefined; // reduced: all active, no scroll tracking

  function stepState(i: number): "done" | "active" | "upcoming" {
    if (active !== undefined) return "done";
    if (reduce) return "done";
    // progress 0..1 across the section; each step owns a third
    const p = scrollYProgress.get();
    if (p > (i + 1) / STEPS.length) return "done";
    if (p > i / STEPS.length) return "active";
    return "upcoming";
  }

  return (
    <section className="border-t border-[#EFEFEA] py-16 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-14 lg:gap-20 items-start">
          {/* Journey */}
          <div ref={ref} className="min-w-0">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              How Rankly works
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight">
              Three steps. <SpectralJourney />
            </h2>

            <div className="mt-12 relative">
              {/* Progressing connector */}
              <div
                aria-hidden="true"
                className="absolute left-[7px] top-2 bottom-8 w-px bg-[#E7E7E2] overflow-hidden"
              >
                <JourneyProgress progress={scrollYProgress} reduce={!!reduce} />
              </div>

              <ol className="space-y-10">
                {STEPS.map((s, i) => {
                  const state = stepState(i);
                  const done = state === "done";
                  const isActive = state === "active";
                  return (
                    <li key={s.n} className="relative flex gap-5 pl-0">
                      {/* node */}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 mt-1 flex h-[15px] w-[15px] shrink-0 items-center justify-center border transition-colors duration-300 ${
                          done || isActive
                            ? "border-[#121214] bg-[#121214]"
                            : "border-[#C9C9C4] bg-white"
                        }`}
                      >
                        {done && <span className="h-[5px] w-[5px] bg-white" />}
                        {isActive && !done && (
                          <span className="h-[5px] w-[5px] rounded-full spectrum-line" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block font-mono text-[10px] tracking-[0.25em] transition-colors duration-300 ${
                            isActive ? "text-violet-700" : done ? "text-[#66666E]" : "text-[#C9C9C4]"
                          }`}
                        >
                          {s.n}
                        </span>
                        <h3
                          className={`mt-1 text-base font-medium transition-colors duration-300 ${
                            isActive || done ? "text-[#121214]" : "text-[#9E9EA4]"
                          }`}
                        >
                          {s.t}
                        </h3>
                        <p
                          className={`mt-1.5 text-xs leading-relaxed max-w-md transition-colors duration-300 ${
                            isActive || done ? "text-[#66666E]" : "text-[#B9B9B4]"
                          }`}
                        >
                          {s.d}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Preview */}
          <div className="min-w-0 lg:pl-6 lg:pt-24">
            <AuthReportPreview />
          </div>
        </div>
      </div>
    </section>
  );
}

import { SpectralEnding } from "@/components/ui/spectral-ending";

function SpectralJourney() {
  return <SpectralEnding>One clear report.</SpectralEnding>;
}

/** Vertical fill driven by section scroll progress (transform-only). */
function JourneyProgress({
  progress,
  reduce,
}: {
  progress: ReturnType<typeof useScroll>["scrollYProgress"];
  reduce: boolean;
}) {
  if (reduce) {
    return <div className="h-full w-full bg-[#B9B9B4]" />;
  }
  return (
    <motion.div
      className="h-full w-full spectrum-border origin-top"
      style={{ scaleY: progress }}
    />
  );
}
