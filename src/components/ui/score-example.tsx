"use client";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Interactive, clearly-labeled illustration of Rankly's scoring philosophy:
 * signals contribute, critical issues weigh heavily, the result is earned.
 * Simplified on purpose — never exposes or mimics the real formula 1:1.
 */

type SignalId = "good" | "missing" | "critical";

export function ScoreExample() {
  const reduce = useReducedMotion();
  const [signals, setSignals] = useState<Record<SignalId, boolean>>({
    good: true,
    missing: true,
    critical: false,
  });

  const score = Math.max(
    0,
    Math.min(
      100,
      70 +
        (signals.good ? 15 : -10) +
        (signals.missing ? -12 : 8) +
        (signals.critical ? -25 : 10)
    )
  );
  const tone = score >= 80 ? "bg-emerald-600" : score >= 60 ? "bg-amber-500" : "bg-rose-500";

  const toggles: { id: SignalId; mark: string; label: string; sub: string; on: boolean; color: string }[] = [
    { id: "good", mark: "✓", label: "GOOD SIGNAL", sub: "present and healthy", on: signals.good, color: "text-emerald-700" },
    { id: "missing", mark: "−", label: "MISSING SIGNAL", sub: "expected but absent", on: signals.missing, color: "text-amber-700" },
    { id: "critical", mark: "!!", label: "CRITICAL ISSUE", sub: "blocks visibility", on: signals.critical, color: "text-rose-700" },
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
          <motion.span
            key={score}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="font-mono text-6xl font-light text-[#121214] leading-none inline-block"
          >
            {score}
          </motion.span>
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
