"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import {
  Check,
  AlertCircle,
  Clock,
  ArrowRight,
  ArrowUpRight,
  X,
  Globe,
} from "lucide-react";
import { useReducedMotion, motion } from "framer-motion";

export type AnalyzeStage =
  | "checking_reuse"
  | "fetching"
  | "reading"
  | "evaluating"
  | "building"
  | "done";

export interface ReusedReportInfo {
  domain: string;
  auditId: string;
  analyzedAt?: string | null;
}

export interface CooldownReportInfo {
  domain: string;
  existingAuditId: string;
  nextAllowedDate?: string;
  lastAnalyzedDate?: string;
}

export interface FinalizeReportInfo {
  auditId: string;
  message: string;
}

export interface AnalyzeProgressModalProps {
  isOpen: boolean;
  url: string;
  activeStage: AnalyzeStage | null;
  completedStages: Set<AnalyzeStage>;
  error?: string | null;
  reusedInfo?: ReusedReportInfo | null;
  cooldownInfo?: CooldownReportInfo | null;
  finalizeInfo?: FinalizeReportInfo | null;
  onRetry?: () => void;
  onClose?: () => void;
}

const STAGES: { id: AnalyzeStage; n: string; label: string }[] = [
  { id: "checking_reuse", n: "01", label: "Checking recent report" },
  { id: "fetching", n: "02", label: "Fetching public signals" },
  { id: "reading", n: "03", label: "Reading page structure" },
  { id: "evaluating", n: "04", label: "Evaluating visibility signals" },
  { id: "building", n: "05", label: "Building report" },
];

function formatAnalyzedAt(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
  );
}

function cleanDomainDisplay(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "website";
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    return parsed.hostname || trimmed;
  } catch {
    return trimmed;
  }
}

export function AnalyzeProgressModal({
  isOpen,
  url,
  activeStage,
  completedStages,
  error,
  reusedInfo,
  cooldownInfo,
  finalizeInfo,
  onRetry,
  onClose,
}: AnalyzeProgressModalProps) {
  const reduceMotion = useReducedMotion();
  const isScanning = activeStage !== null && activeStage !== "done" && !error && !reusedInfo && !cooldownInfo && !finalizeInfo;
  const displayDomain = reusedInfo?.domain || cooldownInfo?.domain || cleanDomainDisplay(url);

  // Keyboard Escape listener when not actively in a critical scan
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isScanning && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isScanning, onClose]);

  if (!isOpen) return null;

  // Compute progress bar width (truthful stage representation)
  const getStageWidth = () => {
    if (activeStage === "checking_reuse") return "20%";
    if (activeStage === "fetching") return "40%";
    if (activeStage === "reading") return "60%";
    if (activeStage === "evaluating") return "80%";
    if (activeStage === "building" || activeStage === "done") return "100%";
    return "0%";
  };

  const getStageNumber = () => {
    if (activeStage === "checking_reuse") return 1;
    if (activeStage === "fetching") return 2;
    if (activeStage === "reading") return 3;
    if (activeStage === "evaluating") return 4;
    if (activeStage === "building" || activeStage === "done") return 5;
    return 0;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analyze-modal-title"
      aria-describedby="analyze-modal-desc"
    >
      {/* Dimmed backdrop with subtle blur */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        onClick={() => {
          if (!isScanning && onClose) onClose();
        }}
        className="fixed inset-0 bg-[#121214]/60 backdrop-blur-xs transition-opacity"
        aria-hidden="true"
      />

      {/* Centered Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.96, y: reduceMotion ? 0 : 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.96, y: reduceMotion ? 0 : 8 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
        className="relative w-full max-w-[460px] bg-white border border-[#EFEFEA] shadow-2xl overflow-hidden my-auto"
      >
        {/* Top 2px restrained spectral accent line (Blue -> Purple -> Pink) */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500"
        />

        {/* Close button — accessible when not in active scanning */}
        {!isScanning && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close analysis dialog"
            className="absolute top-4 right-4 p-1 text-[#8C8C94] hover:text-[#121214] transition-colors rounded-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="p-6 sm:p-8 space-y-6">
          {/* Header section */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
              <span>Rankly</span>
              <span className="text-[#D4D4D0]">·</span>
              <span>Website Intelligence</span>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h2
                id="analyze-modal-title"
                className="text-lg sm:text-xl font-light tracking-tight text-[#121214]"
              >
                {reusedInfo
                  ? "Recent report found"
                  : cooldownInfo
                  ? "Recently analyzed"
                  : finalizeInfo
                  ? "Report saved"
                  : error
                  ? "Analysis couldn't complete"
                  : activeStage === "done"
                  ? "Audit ready"
                  : "Analyzing website"}
              </h2>
              {isScanning && (
                <span className="font-mono text-[10px] text-[#8C8C94] uppercase tracking-wider shrink-0">
                  SEO · AEO · GEO
                </span>
              )}
            </div>

            {/* Target Domain Tag */}
            <div className="flex items-center gap-2 pt-1">
              <Globe className="h-3.5 w-3.5 text-[#8C8C94] shrink-0" aria-hidden="true" />
              <span
                id="analyze-modal-desc"
                className="font-mono text-xs sm:text-sm font-medium text-[#121214] break-all truncate"
                title={url}
              >
                {displayDomain}
              </span>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              CASE 1: SAME-DOMAIN REUSE FOUND
             ───────────────────────────────────────────────────────────── */}
          {reusedInfo && (
            <div className="space-y-4 pt-1">
              <div className="border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-emerald-800">
                  <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  <span className="font-semibold uppercase tracking-wider text-[11px]">
                    Cached audit valid
                  </span>
                </div>
                <p className="text-[#3B3B40] text-xs leading-relaxed">
                  <strong className="text-[#121214]">{reusedInfo.domain}</strong>
                  {formatAnalyzedAt(reusedInfo.analyzedAt) ? (
                    <>
                      {" "}was analyzed on{" "}
                      <strong className="text-[#121214]">
                        {formatAnalyzedAt(reusedInfo.analyzedAt)}
                      </strong>
                      .
                    </>
                  ) : (
                    " was analyzed recently."
                  )}{" "}
                  No new crawl required.
                </p>
                <div className="pt-2 border-t border-emerald-100 flex items-center justify-between text-[11px] text-[#66666E]">
                  <span>7-day audit cooldown active</span>
                  <span className="text-emerald-700 font-medium">Instant report</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                  href={`/audit/${encodeURIComponent(reusedInfo.auditId)}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors"
                >
                  <span>Open report</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              CASE 2: COOLDOWN INFO
             ───────────────────────────────────────────────────────────── */}
          {cooldownInfo && !reusedInfo && (
            <div className="space-y-4 pt-1">
              <div className="border border-[#EFEFEA] bg-[#FBFBFA] p-4 space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-amber-700">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="font-semibold">Recent report exists</span>
                </div>
                <p className="text-[#66666E] text-xs leading-relaxed">
                  {cooldownInfo.lastAnalyzedDate ? (
                    <>
                      <strong className="text-[#121214]">{cooldownInfo.domain}</strong> — last analyzed{" "}
                      <strong className="text-[#121214]">{cooldownInfo.lastAnalyzedDate}</strong>.
                    </>
                  ) : (
                    <>
                      <strong className="text-[#121214]">{cooldownInfo.domain}</strong> was analyzed recently and can be refreshed on:{" "}
                      <strong className="text-[#121214]">{cooldownInfo.nextAllowedDate || "7 days from scan"}</strong>.
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                  href={`/audit/${encodeURIComponent(cooldownInfo.existingAuditId)}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors"
                >
                  <span>View existing report</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              CASE 3: GUEST FINALIZATION RECOVERABLE
             ───────────────────────────────────────────────────────────── */}
          {finalizeInfo && (
            <div className="space-y-4 pt-1">
              <div className="border border-amber-200 bg-amber-50/70 p-4 space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-amber-800">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="font-semibold">Report saved</span>
                </div>
                <p className="text-[#3B3B40] text-xs leading-relaxed">{finalizeInfo.message}</p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                  href={`/audit/${encodeURIComponent(finalizeInfo.auditId)}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors"
                >
                  <span>Open your report</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              CASE 4: ERROR / FAILURE
             ───────────────────────────────────────────────────────────── */}
          {error && (
            <div className="space-y-4 pt-1">
              <div
                className="border border-rose-200 bg-rose-50/70 p-4 font-mono text-xs text-rose-900 space-y-2"
                role="alert"
              >
                <div className="flex items-center gap-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 text-rose-700 shrink-0" />
                  <span>We couldn&apos;t finish this audit</span>
                </div>
                <p className="text-rose-800 text-xs leading-relaxed">{error}</p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] border border-[#D4D4D0] bg-white text-xs font-mono text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors cursor-pointer"
                  >
                    Change URL
                  </button>
                )}
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center justify-center gap-2 bg-[#121214] text-white px-5 py-2.5 min-h-[44px] text-xs font-medium hover:bg-black transition-colors cursor-pointer"
                  >
                    <span>Try again</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              CASE 5: ACTIVE SCANNING & TRUTHFUL STAGES
             ───────────────────────────────────────────────────────────── */}
          {!reusedInfo && !cooldownInfo && !finalizeInfo && !error && (
            <div className="space-y-5 pt-1" aria-live="polite">
              {/* Thin spectral progress bar (Blue -> Purple -> Pink) */}
              <div
                className="relative h-1.5 w-full overflow-hidden bg-[#EFEFEA]"
                role="progressbar"
                aria-label="Audit progress"
                aria-valuemin={0}
                aria-valuemax={5}
                aria-valuenow={getStageNumber()}
                aria-valuetext={
                  activeStage === "checking_reuse"
                    ? "Checking recent report"
                    : activeStage === "fetching"
                    ? "Fetching public signals"
                    : activeStage === "reading"
                    ? "Reading page structure"
                    : activeStage === "evaluating"
                    ? "Evaluating visibility signals"
                    : "Building report"
                }
              >
                <div
                  className="h-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 transition-all duration-500 ease-out"
                  style={{ width: getStageWidth() }}
                />
              </div>

              {/* Truthful 5 stages list */}
              <div className="space-y-2.5 font-mono text-xs">
                {STAGES.map((s) => {
                  const isDone = completedStages.has(s.id);
                  const isActive = activeStage === s.id;

                  return (
                    <div key={s.id} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isDone ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" strokeWidth={2.5} />
                        ) : isActive ? (
                          <span
                            className="h-2 w-2 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 animate-pulse shrink-0 ml-0.5 mr-1"
                            aria-hidden="true"
                          />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-[#D4D4D0] shrink-0 ml-0.5 mr-1" aria-hidden="true" />
                        )}
                        <span
                          className={`truncate ${
                            isDone
                              ? "text-[#121214]"
                              : isActive
                              ? "text-[#121214] font-medium"
                              : "text-[#9E9EA4]"
                          }`}
                        >
                          {s.n} {s.label}
                        </span>
                      </div>

                      <span className="text-[10px] text-[#8C8C94] shrink-0">
                        {isDone ? "Done" : isActive ? "Active" : "Pending"}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#EFEFEA] flex items-center justify-between text-[11px] font-mono text-[#8C8C94]">
                <span>Public signals only</span>
                <span>Deterministic audit</span>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
