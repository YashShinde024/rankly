"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle } from "lucide-react";

/**
 * Editorial, partially-cropped preview of a real Rankly intelligence report.
 * Purely presentational (illustrative sample data, never real user data).
 * Feels like the report is emerging from the background — the payoff waiting
 * behind authentication.
 */

const PILLARS = [
  { label: "SEO", value: 81 },
  { label: "AEO", value: 66 },
  { label: "GEO", value: 58 },
];

export function AuthReportPreview({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className={`relative select-none ${compact ? "max-h-[24vh]" : ""} overflow-hidden`}
    >
      {/* Ghost layer — a second report drifting behind, barely there */}
      <div
        className={`absolute -top-9 -left-8 w-[82%] border border-[#EFEFEA] bg-white/70 ${
          compact ? "opacity-30" : "opacity-50"
        }`}
      >
        <div className="p-4 space-y-2.5">
          <div className="h-2 w-24 bg-[#E7E7E2]" />
          <div className="h-2 w-32 bg-[#F0F0EC]" />
          <div className="h-2 w-20 bg-[#F0F0EC]" />
        </div>
      </div>

      {/* Main report surface */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut", delay: 0.1 }}
        className={`relative mt-6 border border-[#EFEFEA] bg-white shadow-[0_1px_2px_rgba(18,18,20,0.03),0_20px_60px_-24px_rgba(18,18,20,0.12)] ${
          compact ? "p-4" : "p-6 sm:p-7"
        }`}
      >
        <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />

        {/* Report identity */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center border border-[#EFEFEA] bg-[#FCFCFA] font-mono text-[11px] font-semibold text-[#121214]">
            y
          </span>
          <span className="font-mono text-xs text-[#121214]">yash.in</span>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-[#B9B9B4]">
            Intelligence report
          </span>
        </div>

        {/* Overall score */}
        <div className="mt-5 flex items-end gap-3">
          <span className={`font-mono font-light leading-none spectral-text ${compact ? "text-4xl" : "text-6xl"}`}>
            74
          </span>
          <span className="font-mono text-xs text-[#66666E] pb-1">/ 100 · Moderate</span>
        </div>

        {/* Pillar bars */}
        <div className={`grid grid-cols-3 gap-4 ${compact ? "mt-4" : "mt-6"}`}>
          {PILLARS.map((p) => (
            <div key={p.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[9px] uppercase tracking-wider text-[#9E9EA4]">{p.label}</span>
                <span className="font-mono text-[11px] font-semibold text-[#121214]">{p.value}</span>
              </div>
              <div className="h-[3px] bg-[#EFEFEA] overflow-hidden">
                <div
                  className="h-full bg-[#121214]"
                  style={{ width: `${p.value}%`, transformOrigin: "left" }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Opportunities */}
        <div className={`border-t border-[#EFEFEA] ${compact ? "mt-4 pt-3" : "mt-6 pt-4"} space-y-2.5`}>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block">
            12 opportunities found
          </span>
          {!compact && (
            <>
              <div className="flex items-start gap-2 text-[11px] text-[#66666E]">
                <AlertCircle className="h-3 w-3 mt-px shrink-0 text-rose-600" />
                <span className="truncate">
                  Meta description missing on 4 crawled templates
                  <span className="ml-2 font-mono text-[9px] uppercase tracking-wider text-rose-700">Critical</span>
                </span>
              </div>
              <div className="flex items-start gap-2 text-[11px] text-[#66666E]">
                <AlertCircle className="h-3 w-3 mt-px shrink-0 text-amber-600" />
                <span className="truncate">
                  FAQ schema could strengthen answer-engine coverage
                  <span className="ml-2 font-mono text-[9px] uppercase tracking-wider text-amber-700">High</span>
                </span>
              </div>
            </>
          )}
        </div>
      </motion.div>

      {/* Bottom fade — the report continues beyond view */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-16 sm:h-24 bg-gradient-to-t from-[#FBFBFA] to-transparent ${
          compact ? "h-10" : ""
        }`}
      />
    </div>
  );
}
