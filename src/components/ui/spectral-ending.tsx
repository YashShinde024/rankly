import React from "react";

/**
 * SpectralEnding — Rankly's signature typography treatment.
 *
 * Applies the animated blue → purple → pink gradient to the FINAL word or
 * phrase of an important heading, while the rest of the heading stays black.
 *
 * Usage:
 *   <h1>Let&apos;s get to know you, <SpectralEnding>better.</SpectralEnding></h1>
 *
 * - Inline span: zero layout impact, wraps safely across lines
 * - 9s gradient cycle (within the 8–12s signature window)
 * - prefers-reduced-motion: falls back to the static spectral gradient
 *   (handled by the .spectral-text CSS utility)
 * - Contrast: all gradient stops meet AA on the off-white background
 *
 * Reserve it for one ending per major heading — never labels, paragraphs,
 * or buttons.
 */
export function SpectralEnding({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`spectral-text ${className}`}>{children}</span>;
}
