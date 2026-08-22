"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Shared premium-motion primitives.
 * Principles: transform/opacity only, animate ONCE on viewport entry,
 * static final state under prefers-reduced-motion, nothing continuous
 * except explicitly decorative flow lines.
 */

/* ─────────────── AnimatedBar ───────────────
   Grows from 0 to its target width when entering the viewport. */
export function AnimatedBar({
  value,
  className = "",
  trackClassName = "bg-[#EFEFEA]",
  fillClassName = "bg-[#121214]",
  height = 6,
  delay = 0,
  label,
}: {
  value: number; // 0–100
  className?: string;
  trackClassName?: string;
  fillClassName?: string;
  height?: number;
  delay?: number;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`overflow-hidden ${trackClassName} ${className}`}
      style={{ height }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <motion.div
        className={`h-full ${fillClassName}`}
        style={{ width: `${Math.max(1, clamped)}%`, transformOrigin: "left" }}
        initial={{ scaleX: reduce ? 1 : 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: reduce ? 0 : 0.9, delay: reduce ? 0 : delay, ease: [0.21, 0.47, 0.32, 0.98] }}
      />
    </div>
  );
}

/* ─────────────── SpectralFlowLine ───────────────
   Hairline connector with a single slow spectral pulse traveling along it —
   reads as information moving through the product. CSS-driven, one element. */
export function SpectralFlowLine({
  vertical = false,
  className = "",
}: {
  vertical?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flow-line ${vertical ? "flow-line-vertical" : ""} ${className}`}
    />
  );
}
