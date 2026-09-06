"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Shared premium-motion primitives (no animation library).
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
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -40px 0px", threshold: 0 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      ref={ref}
      className={`overflow-hidden ${trackClassName} ${className}`}
      style={{ height }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div
        className={`h-full ${fillClassName} transition-transform duration-700 ease-out motion-reduce:transition-none motion-reduce:transform-none`}
        style={{
          width: `${Math.max(1, clamped)}%`,
          transformOrigin: "left",
          transform: inView ? "scaleX(1)" : "scaleX(0)",
          transitionDelay: `${delay}s`,
        }}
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
