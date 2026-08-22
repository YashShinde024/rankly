"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Data visualizations for Rankly reports.
 * All charts are hand-rolled SVG/CSS from real audit data — no chart libraries,
 * fully responsive, accessible via role="img" + aria-label, and print-friendly.
 * Charts animate ONCE when entering the viewport; static under reduced motion.
 */

/* ─────────────── Overall score donut ─────────────── */

export function OverallScoreDonut({ score }: { score: number }) {
  const reduce = useReducedMotion();
  const size = 132;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(100, score));
  const dash = (filled / 100) * c;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Overall visibility score: ${score} out of 100.`}
      >
        <defs>
          <linearGradient id="score-donut-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        {/* track */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EFEFEA" strokeWidth={stroke} />
        {/* value — draws once in view */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#score-donut-grad)"
          strokeWidth={stroke}
          strokeLinecap="butt"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={{ strokeDasharray: reduce ? `${dash} ${c - dash}` : `0 ${c}` }}
          whileInView={{ strokeDasharray: `${dash} ${c - dash}` }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: reduce ? 0 : 1.1, ease: [0.21, 0.47, 0.32, 0.98] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-3xl font-light text-[#121214] leading-none">{score}</span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-[#9E9EA4] mt-1">/ 100</span>
      </div>
    </div>
  );
}

/* ─────────── SEO/AEO/GEO comparison bars ─────────── */

interface PillarBar {
  label: string;
  tag: string;
  value: number;
}

export function PillarComparisonBars({
  pillars,
}: {
  pillars: { seo: { score: number }; aeo: { score: number }; geo: { score: number } };
}) {
  const reduce = useReducedMotion();
  const rows: PillarBar[] = [
    { label: "Search", tag: "SEO", value: pillars.seo.score },
    { label: "Answers", tag: "AEO", value: pillars.aeo.score },
    { label: "Generative", tag: "GEO", value: pillars.geo.score },
  ];
  const best = Math.max(...rows.map((r) => r.value));

  return (
    <div
      role="img"
      aria-label={`Pillar comparison — SEO ${rows[0].value}, AEO ${rows[1].value}, GEO ${rows[2].value} out of 100.`}
      className="space-y-4"
    >
      {rows.map((row, i) => (
        <div key={row.tag}>
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
              {row.label} <span className="text-[#B9B9B4]">· {row.tag}</span>
            </span>
            <span className="font-mono text-xs font-semibold text-[#121214]">{row.value}</span>
          </div>
          <div className="h-[6px] bg-[#EFEFEA] overflow-hidden">
            <motion.div
              className={`h-full ${
                row.value === best
                  ? "bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500"
                  : "bg-[#121214]"
              }`}
              style={{ width: `${Math.max(1, row.value)}%`, transformOrigin: "left" }}
              initial={{ scaleX: reduce ? 1 : 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{
                duration: reduce ? 0 : 0.9,
                delay: reduce ? 0 : i * 0.12,
                ease: [0.21, 0.47, 0.32, 0.98],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────── Category mini-bars ─────────────── */

export function CategoryMiniBar({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const tone =
    value >= 80 ? "bg-emerald-600" : value >= 60 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="mt-2 h-[3px] bg-[#EFEFEA] overflow-hidden" aria-hidden="true">
      <motion.div
        className={`h-full ${tone}`}
        style={{ width: `${Math.max(1, value)}%`, transformOrigin: "left" }}
        initial={{ scaleX: reduce ? 1 : 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: reduce ? 0 : 0.7, ease: "easeOut" }}
      />
    </div>
  );
}
