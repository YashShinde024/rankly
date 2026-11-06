"use client";

import React from "react";

interface AdPlaceholderProps {
  width: number;
  height: number;
  className?: string;
}

/**
 * Minimal reserved-space container matching Rankly's design system.
 * Keeps layout shifts (CLS) to 0 before the ad loads.
 */
export function AdPlaceholder({ width, height, className = "" }: AdPlaceholderProps) {
  return (
    <div
      style={{ width: `${width}px`, height: `${height}px`, maxWidth: "100%" }}
      className={`bg-[#FAFAF8] border border-[#EFEFEA] flex flex-col items-center justify-center text-center select-none ${className}`}
      aria-hidden="true"
    >
      <span className="font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4]">
        Advertisement
      </span>
    </div>
  );
}

