"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { RanklyLogo } from "@/components/ui/rankly-logo";
import { AuthIntelligenceGraph } from "@/components/auth/auth-intelligence-graph";
import { SpectralEnding } from "@/components/ui/spectral-ending";

export type AuthExperienceMode = "signin" | "signup" | "forgot" | "verify";

const STEPS = [
  { n: "01", title: "Add website", desc: "Point Rankly at any public URL." },
  { n: "02", title: "Understand visibility", desc: "Evidence-based SEO, AEO & GEO scoring." },
  { n: "03", title: "Discover improvements", desc: "Prioritized fixes, not generic advice." },
];

interface AuthExperienceProps {
  mode: AuthExperienceMode;
  children: React.ReactNode;
}

/**
 * "The report is waiting" — asymmetric editorial auth canvas.
 * Desktop: left editorial column (55–60%) + embedded form column (40–45%),
 * separated by a hairline with a small spectral signature segment.
 * Mobile: brand → cropped report preview → form (never a stacked desktop).
 */
export function AuthExperience({ mode, children }: AuthExperienceProps) {
  const reduce = useReducedMotion();

  const showPreview = mode !== "signup";

  const editorial = (() => {
    if (mode === "signup") {
      return (
        <>
          <h1 className="text-3xl xl:text-[2.75rem] font-light tracking-tight leading-[1.12]">
            Start with a clearer view of{" "}
            <SpectralEnding>your website.</SpectralEnding>
          </h1>
          <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-md">
            Three steps between you and a clearer picture of how search engines,
            answer engines, and AI systems read your website.
          </p>
          <ol className="mt-10 space-y-0 border-t border-[#EFEFEA]">
            {STEPS.map((s) => (
              <li
                key={s.n}
                className="flex items-baseline gap-5 border-b border-[#EFEFEA] py-5"
              >
                <span className="font-mono text-xs text-[#B9B9B4] shrink-0">{s.n}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[#121214]">{s.title}</span>
                  <span className="block text-xs text-[#66666E] mt-0.5">{s.desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      );
    }

    if (mode === "forgot") {
      return (
        <>
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
            Account recovery
          </span>
          <h1 className="mt-4 text-3xl xl:text-4xl font-light tracking-tight leading-[1.15]">
            We&apos;ll get you <SpectralEnding>back in.</SpectralEnding>
          </h1>
          <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-md">
            Enter your email and we&apos;ll send a secure link to choose a new
            password. Your reports stay exactly where you left them.
          </p>
        </>
      );
    }

    // signin + verify share the anticipation story
    return (
      <>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Rankly Intelligence
        </span>
        <h1 className="mt-4 text-3xl xl:text-[2.75rem] font-light tracking-tight leading-[1.12]">
          Your next insight is{" "}
          <SpectralEnding>one sign-in away.</SpectralEnding>
        </h1>
        <p className="mt-4 text-sm text-[#66666E] leading-relaxed max-w-md">
          {mode === "verify"
            ? "Your report configuration is saved and waiting. Confirm your email to step inside."
            : "Your website intelligence is already prepared — scores, evidence, and priorities are waiting on the other side."}
        </p>
      </>
    );
  })();

  return (
    <div className="relative min-h-screen bg-[#FBFBFA] text-[#121214] overflow-x-clip">
      {/* Ambient depth — extremely subtle */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(50% 45% at 18% 12%, rgba(139,92,246,0.05), transparent 70%), radial-gradient(45% 40% at 85% 90%, rgba(59,130,246,0.035), transparent 70%)",
        }}
      />

      <div className="relative mx-auto min-h-screen w-full max-w-[1440px] grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* ─── Left: editorial experience (desktop) ─── */}
        <aside className="hidden lg:flex flex-col px-12 xl:px-20 py-10 min-w-0">
          <Link
            href="/"
            aria-label="Rankly home"
            className="inline-flex w-fit hover:opacity-80 transition-opacity"
          >
            <RanklyLogo height={16} priority />
          </Link>

          <motion.div
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="my-auto py-12 max-w-xl"
          >
            {editorial}

            {showPreview && (
              <div className="mt-12">
                <AuthIntelligenceGraph />
              </div>
            )}
          </motion.div>

          <p className="text-[11px] text-[#B9B9B4]">
            A product by{" "}
            <a
              href="https://nyxen.in"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#66666E] transition-colors"
            >
              Nyxen
            </a>
          </p>
        </aside>

        {/* Hairline divider with spectral signature segment */}
        <div aria-hidden="true" className="hidden lg:block absolute inset-y-0 left-[calc(54.545%-1px)] w-px bg-[#EFEFEA]">
          <span className="absolute top-0 h-40 w-[2px] -translate-x-[0.5px] spectrum-line opacity-80" />
        </div>

        {/* ─── Right: the form, embedded in the page ─── */}
        <main className="flex min-w-0 flex-col border-[#EFEFEA] lg:border-l px-5 sm:px-10 xl:px-14 py-8 lg:py-10">
          {/* Mobile brand row */}
          <div className="lg:hidden">
            <Link href="/" aria-label="Rankly home" className="inline-flex hover:opacity-80 transition-opacity">
              <RanklyLogo height={16} priority />
            </Link>
          </div>

          {/* Mobile: compact cropped preview (never the full desktop composition) */}
          {showPreview && (
            <div className="lg:hidden mt-6 -mx-5 sm:-mx-10 px-5 sm:px-10">
              <AuthIntelligenceGraph compact />
            </div>
          )}

          <motion.div
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut", delay: 0.08 }}
            className="flex-1 flex flex-col justify-center w-full max-w-md mx-auto lg:mx-0 lg:ml-auto xl:pr-4 pt-6 pb-8 lg:py-0"
          >
            {children}
          </motion.div>

          {/* Mobile footer line */}
          <p className="lg:hidden text-[11px] text-[#B9B9B4] text-center pt-6">
            A product by{" "}
            <a
              href="https://nyxen.in"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#66666E] transition-colors"
            >
              Nyxen
            </a>
          </p>
        </main>
      </div>
    </div>
  );
}
