"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { RanklyLogo } from "@/components/ui/rankly-logo";

export type AuthExperienceMode = "signin" | "signup" | "forgot" | "verify";

/**
 * SIGNAL GATE — refined responsive shell.
 *
 * TWO intentional compositions:
 *   Desktop (lg+): asymmetric editorial workspace — left narrative column
 *   with the signal rail, right authentication panel (440px) with real
 *   presence (border + light depth).
 *   Mobile: focused single-column surface; the signal system reduces to a
 *   compact horizontal element above the form.
 *
 * One metadata system only:  RANKLY / WORKSPACE · ● SECURE SESSION
 */

/** Vertical signal rail — three domains, subtle staggered presence. */
function SignalRail() {
  const nodes = [
    { label: "SEARCH", line: "bg-blue-400" },
    { label: "ANSWERS", line: "bg-violet-400" },
    { label: "AI", line: "bg-pink-400" },
  ];
  return (
    <div className="relative mt-14 max-w-xs" aria-hidden="true">
      <span className="absolute left-[5px] top-2 bottom-2 w-px bg-[#EFEFEA]" />
      <ol className="space-y-6">
        {nodes.map((n, i) => (
          <li key={n.label} className="relative flex items-center gap-4">
            <span
              className={`h-[11px] w-[11px] rounded-full border-2 bg-white shrink-0 ${
                i === 1 ? "border-violet-500" : "border-[#C9C9C4]"
              }`}
            />
            <span className="flex items-center gap-3 min-w-0">
              <span className={`font-mono text-[10px] tracking-[0.25em] ${i === 1 ? "text-[#121214]" : "text-[#8C8C94]"}`}>
                {n.label}
              </span>
              <span className={`h-px w-10 ${n.line} opacity-40`} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Compact mobile variant of the same signal system. */
export function SignalStrip() {
  return (
    <div aria-hidden="true" className="flex items-center gap-2.5 mb-7">
      {["SEARCH", "ANSWERS", "AI"].map((s, i) => (
        <span key={s} className="flex items-center gap-2.5">
          <span className="font-mono text-[9px] tracking-[0.25em] text-[#B9B9B4]">{s}</span>
          {i < 2 && <span className={`h-px w-4 ${["bg-blue-300", "bg-violet-300"][i]} opacity-50`} />}
        </span>
      ))}
    </div>
  );
}

interface AuthExperienceProps {
  mode: AuthExperienceMode;
  /** Changes when the panel's internal view changes — drives the crossfade. */
  viewKey?: string;
  children: React.ReactNode;
}

export function AuthExperience({ mode, viewKey, children }: AuthExperienceProps) {
  const reduce = useReducedMotion();

  const status =
    mode === "signup"
      ? "SIGNAL REGISTRATION"
      : mode === "forgot"
        ? "ACCESS RECOVERY"
        : mode === "verify"
          ? "SIGNAL SENT"
          : "IDENTITY CHECK";

  return (
    <div className="relative min-h-screen bg-[#FBFBFA] text-[#121214] overflow-x-clip flex flex-col">
      {/* Ambient depth — extremely subtle */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(50% 45% at 18% 12%, rgba(139,92,246,0.05), transparent 70%), radial-gradient(45% 40% at 85% 90%, rgba(59,130,246,0.035), transparent 70%)",
        }}
      />

      {/* Single metadata system: brand + session status */}
      <header className="relative mx-auto w-full max-w-[1200px] px-5 sm:px-10 pt-6 flex items-center justify-between gap-4">
        <Link href="/" aria-label="Rankly home" className="inline-flex hover:opacity-80 transition-opacity shrink-0">
          <RanklyLogo height={16} priority />
        </Link>
        <span className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#9E9EA4] truncate">
          Rankly / Workspace
          <span aria-hidden="true" className="mx-2 text-[#D4D4D0]">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Secure session
          </span>
        </span>
      </header>

      {/* Workspace composition */}
      <main className="relative flex-1 mx-auto w-full max-w-[1200px] px-5 sm:px-10 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(380px,460px)] lg:gap-20 xl:gap-28 items-center">
        {/* ─── Left: editorial narrative (desktop) ─── */}
        <motion.aside
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="hidden lg:block min-w-0 pr-4"
        >
          <motion.p
            key={status}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35 }}
            className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#9E9EA4]"
          >
            {status}
          </motion.p>
          <SignalRail />
        </motion.aside>

        {/* ─── Right: the auth panel — real presence, not a floating card ─── */}
        <section
          aria-label={status.toLowerCase()}
          className="w-full min-w-0 bg-white border border-[#E7E7E2] shadow-[0_1px_2px_rgba(18,18,20,0.04),0_10px_32px_-18px_rgba(18,18,20,0.10)] p-6 sm:p-8 lg:p-10 relative"
        >
          {/* Spectral signature hairline along the panel's top edge */}
          <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-70" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={viewKey ?? mode}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: "easeOut" }}
              className="w-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </section>
      </main>

      {/* Footer metadata */}
      <footer className="relative mx-auto w-full max-w-[1200px] px-5 sm:px-10 pb-6 flex items-center justify-between gap-4 font-mono text-[9px] uppercase tracking-[0.25em] text-[#B9B9B4]">
        <span>01 / Identity</span>
        <span>
          A product by{" "}
          <a
            href="https://nyxen.in"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-[#66666E] transition-colors normal-case tracking-normal"
          >
            Nyxen
          </a>
        </span>
      </footer>
    </div>
  );
}

/** Compact mobile signal strip — exported for the panel header on small screens. */
export function MobileSignalContext({ children }: { children?: React.ReactNode }) {
  return (
    <div className="lg:hidden">
      <SignalStrip />
      {children}
    </div>
  );
}
