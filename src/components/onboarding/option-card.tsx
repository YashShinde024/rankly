"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, type LucideIcon } from "lucide-react";

/**
 * OnboardingOptionCard — the single reusable selection control for all
 * onboarding choice steps.
 *
 * Design contract:
 * - The entire card is the control (role="radio"); no corner radio buttons.
 * - Selection NEVER changes card dimensions: the border stays 1px, the
 *   spectral accent is an absolutely-positioned 2px line, the check is
 *   absolutely positioned. Only color changes.
 * - Equal height comes from the CSS Grid parent (items stretch by default).
 * - Touch target ≥ 44px, visible focus ring, reduced-motion-safe check pop.
 */

export interface OnboardingOptionCardProps {
  /** Stable option id (also used as part of the radiogroup naming). */
  id: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  /** Small mono label, e.g. "Recommended" or "SEO + AEO + GEO". */
  badge?: string;
  badgeTone?: "spectral" | "neutral";
  selected: boolean;
  onSelect: () => void;
  /** Slightly larger emphasis for the primary recommendation row. */
  featured?: boolean;
  /** Mobile-friendly compact variant: hides the description below sm, tighter padding. */
  compact?: boolean;
}

export function OnboardingOptionCard({
  id,
  title,
  description,
  icon: Icon,
  badge,
  badgeTone = "neutral",
  selected,
  onSelect,
  featured = false,
  compact = false,
}: OnboardingOptionCardProps) {
  const reduce = useReducedMotion();

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-option={id}
      className={`group relative text-left w-full border bg-white outline-none transition-colors duration-150 cursor-pointer
        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]
        active:bg-[#F7F7F4]
        ${
          selected
            ? "border-[#121214] bg-[#FCFCFB]"
            : "border-[#EFEFEA] hover:border-[#C9C9C4] hover:bg-[#FCFCFB]"
        }`}
    >
      {/* Selected accent — absolute, zero layout impact. A 1px animated
          spectral perimeter (blue→purple→pink) communicates "this area is
          active" without rainbow-filling the card. Degrades to a solid dark
          border under reduced motion (see globals.css). */}
      {selected && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 spectrum-border"
            style={{
              padding: "1px",
              WebkitMask:
                "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-90"
          />
        </>
      )}

      {/* Consistent check position — absolute top-right */}
      <span
        className={`absolute top-3 right-3 flex h-5 w-5 items-center justify-center border transition-colors ${
          selected
            ? "border-[#121214] bg-[#121214] text-white"
            : "border-transparent bg-transparent text-transparent"
        }`}
        aria-hidden="true"
      >
        <motion.span
          initial={reduce || !selected ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.15 }}
          className="flex"
        >
          <Check className="h-3 w-3" strokeWidth={3} />
        </motion.span>
      </span>

      <div className={`${compact ? "p-3 sm:p-4" : "p-4"} ${featured ? "sm:p-5" : ""} pr-10`}>
        {/* Badge */}
        {badge && (
          <span
            className={`mb-2 inline-block px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider border ${
              badgeTone === "spectral"
                ? "text-violet-900 border-violet-200 bg-violet-50/60"
                : "text-[#66666E] border-[#EFEFEA] bg-[#FCFCFA]"
            }`}
          >
            {badge}
          </span>
        )}

        <div className="flex items-start gap-3">
          {Icon && (
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center border transition-colors ${
                selected ? "border-[#121214]/25 bg-[#FBFBFA]" : "border-[#EFEFEA] bg-[#FCFCFA]"
              }`}
              aria-hidden="true"
            >
              <Icon className="h-4 w-4 text-[#121214]" strokeWidth={1.5} />
            </span>
          )}
          <span className="block min-w-0 pt-0.5">
            <span className="block text-sm font-medium text-[#121214] leading-snug">
              {title}
            </span>
            {description && (
              <span
                className={`mt-1 block text-[11px] text-[#66666E] leading-relaxed ${
                  compact ? "hidden sm:block" : ""
                }`}
              >
                {description}
              </span>
            )}
          </span>
        </div>
      </div>
    </button>
  );
}

/** Standard radiogroup wrapper — consistent semantics for every choice step. */
export function OptionGrid({
  label,
  children,
  cols = 2,
}: {
  label: string;
  children: React.ReactNode;
  cols?: 2 | 3;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`grid gap-3 grid-cols-1 ${
        cols === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      {children}
    </div>
  );
}
