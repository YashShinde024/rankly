"use client";

import React, { useEffect, useState } from "react";
import { motion, useScroll, useSpring, useReducedMotion } from "framer-motion";

/**
 * PageProgress — the single global spectral scroll-progress indicator.
 *
 * Mounted exactly once, from the root layout, so it exists on every route
 * (including auth pages and About, which render no navbar).
 *
 * Root cause this replaces: the previous implementation pinned itself to
 * `top: 56px` (the navbar height). On routes without a navbar the bar floated
 * mid-viewport like a stray decoration. It now sits flush at the top of the
 * viewport (plus iOS safe-area), independent of any page chrome.
 *
 * - position: fixed, top/left 0, full-width track, transform-only fill
 *   (compositor-friendly — no layout properties animated)
 * - pointer-events: none, no layout impact
 * - deterministic SSR output (scaleX starts at 0 on server and client)
 * - reduced motion: unanimated static fill driven by a passive rAF-throttled
 *   scroll listener (progress still visible, nothing auto-animates)
 */
export function PageProgress() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    restDelta: 0.001,
  });

  // Reduced-motion path: track progress without springs or animation.
  const [manualScale, setManualScale] = useState(0);
  useEffect(() => {
    if (!reduce) return;
    let raf = 0;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setManualScale(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduce]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[60] w-full"
      style={{ marginTop: "env(safe-area-inset-top, 0px)" }}
    >
      {reduce ? (
        <div
          className="h-[2px] w-full origin-left spectrum-line opacity-70"
          style={{ transform: `scaleX(${manualScale})` }}
        />
      ) : (
        <motion.div
          className="h-[2px] w-full origin-left spectrum-border opacity-70"
          style={{ scaleX: smoothScaleX }}
        />
      )}
    </div>
  );
}
