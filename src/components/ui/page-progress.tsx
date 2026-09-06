"use client";

import React, { useEffect, useState } from "react";

/**
 * PageProgress — the single global spectral scroll-progress indicator.
 *
 * Mounted exactly once, from the root layout, so it exists on every route
 * (including auth pages and About, which render no navbar).
 *
 * Zero animation-library cost: a passive rAF-throttled scroll listener drives
 * a compositor-friendly scaleX transform. Same visuals and placement contract
 * as before (fixed top, safe-area aware, pointer-events none, deterministic
 * SSR output starting at 0).
 */
export function PageProgress() {
  const [scale, setScale] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScale(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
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
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[60] w-full"
      style={{ marginTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div
        className="h-[2px] w-full origin-left spectrum-border opacity-70"
        style={{ transform: `scaleX(${scale})` }}
      />
    </div>
  );
}
