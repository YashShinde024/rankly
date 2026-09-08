"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Download, Link2, Check, ArrowUpRight, AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react";
import { SeoAuditReport } from "@/types/audit";
import { isRanklyCertified, evaluateCertificationEligibility } from "@/lib/certification/eligibility";
import { useAuth } from "@/components/auth/auth-provider";

interface AuditHeaderProps {
  report: SeoAuditReport;
  activeTab?: "overview" | "details";
  isNewlyOnboarded?: boolean;
  /**
   * Authoritative Firestore creation date (ISO). When present it is the
   * single source of truth for the displayed "Analyzed" timestamp —
   * report.formattedDate is only a legacy fallback (e.g. demo reports).
   */
  analyzedAt?: string | null;
}

function formatAnalyzedLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
  );
}

export function AuditHeader({ report, activeTab = "overview", analyzedAt }: AuditHeaderProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [downloadState, setDownloadState] = useState<"idle" | "preparing" | "downloaded">("idle");
  const [exportError, setExportError] = useState<string | null>(null);
  const { getIdToken } = useAuth();

  /**
   * Clipboard with fallback: `navigator.clipboard` is unavailable in
   * non-secure contexts and older browsers, so a hidden-textarea
   * `execCommand("copy")` path keeps the control functional everywhere.
   */
  const copyWithFallback = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to the legacy path
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    const ok = await copyWithFallback(window.location.href);
    setCopyFailed(!ok);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  /**
   * Authenticated PDF/document export.
   *
   * A plain `window.open` starts a NEW browser request that carries NO
   * Firebase Authorization header — private reports were then correctly
   * rejected as unauthenticated. Instead the document is fetched here with a
   * fresh Bearer ID token and handed to the browser as a Blob download.
   *
   * Security: tokens never appear in query strings; no permanent signed
   * public URLs are created; private reports stay owner-only server-side.
   */
  const handleExportPdf = async () => {
    if (downloadState === "preparing") return;
    setDownloadState("preparing");
    setExportError(null);
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/audit/${encodeURIComponent(report.id)}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error("This report is unavailable or has expired.");
        }
        if (res.status === 503) {
          throw new Error("Rankly's storage is temporarily unavailable. Please try again shortly.");
        }
        throw new Error("Couldn't generate the audit document. Please try again.");
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const safeName = (report.domain || "website").toLowerCase().replace(/[^a-z0-9]/gi, "-");
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `rankly-audit-${safeName}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      // Revoke on a delay so slow browsers finish writing the file first.
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setDownloadState("downloaded");
    } catch (err) {
      setDownloadState("idle");
      setExportError(err instanceof Error ? err.message : "Couldn't generate the audit document. Please try again.");
    }
  };

  // Firestore's createdAt is authoritative when available; formattedDate is
  // the legacy/demo fallback so no competing timestamps are introduced.
  const analyzedLabel = analyzedAt ? formatAnalyzedLabel(analyzedAt) || report.formattedDate : report.formattedDate;

  return (
    <header className="border-b border-[#EFEFEA] bg-[#FBFBFA] pt-8 pb-6">
      <div className="mx-auto max-w-6xl px-6 space-y-6">
        {/* Confirmed Persistence Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white border border-[#EFEFEA] text-xs font-mono">
          <div className="flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Audit saved securely</span>
          </div>

          <Link
            href={`/audit/${report.id}/details`}
            className="inline-flex items-center gap-1 text-[#121214] font-medium hover:text-[#2563EB] transition-colors"
          >
            <span>View audit details</span>
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Top Reference & Metadata Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#66666E] hover:text-[#121214] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>New audit</span>
            </Link>
            <span className="text-[#D4D4D0]">|</span>
            <span className="font-mono text-xs text-[#66666E]">
              AUDIT <strong className="text-[#121214] font-medium">#{report.id}</strong>
            </span>
          </div>

          {/* Action Bar */}
          <div className="flex items-center gap-2 sm:gap-3 text-xs font-mono">
            <button
              onClick={() => void handleExportPdf()}
              disabled={downloadState === "preparing"}
              className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
              title="Download print-ready audit document"
            >
              {downloadState === "downloaded" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                {downloadState === "preparing"
                  ? "Preparing…"
                  : downloadState === "downloaded"
                    ? "Downloaded"
                    : "Export report"}
              </span>
            </button>

            <button
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 border border-[#EFEFEA] bg-white px-3 py-1.5 text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  <span className="text-emerald-700">Link copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Copy report link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Copy failure — clipboard unavailable; the URL remains selectable */}
        {copyFailed && !copied && (
          <div role="status" className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-mono flex items-start gap-2">
            <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
            <span>Copying isn&apos;t available in this browser — copy the address bar URL manually.</span>
          </div>
        )}

        {/* Export failure with explicit retry — never a silent dead end */}
        {exportError && (
          <div
            role="alert"
            className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            <span className="flex items-start gap-2 flex-1 min-w-[200px]">
              <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
              <span>{exportError}</span>
            </span>
            <button
              onClick={() => void handleExportPdf()}
              disabled={downloadState === "preparing"}
              className="inline-flex items-center gap-1 min-h-[32px] px-3 border border-rose-300 bg-white text-rose-900 font-medium hover:border-rose-400 transition-colors disabled:opacity-60"
            >
              Retry
            </button>
          </div>
        )}

        {/* Domain Title — date first, then the score anchor below */}
        <div className="mt-2 flex flex-col md:flex-row md:items-baseline justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="text-2xl sm:text-4xl font-light tracking-tight text-[#121214]">
                {report.domain || "Website unavailable"}
              </h1>
              {report.url && (
                <a
                  href={report.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-[#66666E] hover:text-[#121214] inline-flex items-center gap-1"
                  aria-label={`Visit ${report.domain} in new window`}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {/* Authoritative analyzed date — Firestore createdAt */}
            {analyzedLabel && (
              <p className="mt-2 font-mono text-xs text-[#66666E]" title={analyzedAt ?? undefined}>
                Analyzed {analyzedLabel}
              </p>
            )}
          </div>

          {/* Navigation Views */}
          <nav className="flex items-center gap-6 font-mono text-xs shrink-0" aria-label="Audit views">
            <Link
              href={`/audit/${report.id}`}
              className={`transition-colors pb-1 ${
                activeTab === "overview"
                  ? "text-[#121214] font-semibold border-b-2 border-[#121214]"
                  : "text-[#66666E] hover:text-[#121214]"
              }`}
            >
              Overview
            </Link>
            <Link
              href={`/audit/${report.id}/details`}
              className={`transition-colors pb-1 ${
                activeTab === "details"
                  ? "text-[#121214] font-semibold border-b-2 border-[#121214]"
                  : "text-[#66666E] hover:text-[#121214]"
              }`}
            >
              Diagnostics
            </Link>
          </nav>
        </div>

        {/* OVERALL SCORE ANCHOR — the visual center of the report. Deterministic
            scores only; AI interpretation never appears beside them. */}
        <div className="border border-[#EFEFEA] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8">
          <div className="flex items-baseline gap-3 shrink-0">
            <span className="font-mono text-5xl sm:text-6xl font-light tracking-tight text-[#121214] tabular-nums leading-none">
              {report.overallScore}
            </span>
            <span className="font-mono text-xs uppercase tracking-widest text-[#8C8C94] leading-tight">
              / 100<br />Overall
            </span>
          </div>
          <div aria-hidden="true" className="hidden sm:block h-10 w-px bg-[#EFEFEA]" />
          <dl className="grid grid-cols-3 gap-4 sm:gap-8 flex-1 min-w-0">
            {(
              [
                ["SEO", report.pillars.seo.score],
                ["AEO", report.pillars.aeo.score],
                ["GEO", report.pillars.geo.score],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dd className="font-mono text-xl sm:text-2xl font-light text-[#121214] tabular-nums">{value}</dd>
                <dt className="mt-0.5 font-mono text-[9px] sm:text-[10px] uppercase tracking-wider text-[#8C8C94]">
                  {label}
                </dt>
              </div>
            ))}
          </dl>
        </div>

        {/* Certification status — distinguishes score threshold passed vs certification eligibility passed */}
        {isRanklyCertified(report) ? (
          <div className="border border-[#121214] bg-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span
                className="inline-flex items-center gap-1.5 bg-[#121214] text-white font-mono text-[11px] font-semibold tracking-widest uppercase px-2.5 py-1"
                aria-label={`Rankly Certified — score ${report.overallScore} out of 100`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Rankly Certified</span>
              </span>
              <span className="font-mono text-xs text-[#66666E]">
                Certified for Exceptional Web Visibility · Rankly Score {report.overallScore}/100
              </span>
            </div>
            <Link
              href={`/certificate/${encodeURIComponent(report.id)}`}
              className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-3.5 py-1.5 font-mono text-xs font-medium hover:bg-black transition-colors"
            >
              <span>View &amp; Verify Certificate</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : report.overallScore >= 97 ? (
          (() => {
            const gateReport = evaluateCertificationEligibility(report);
            return (
              <div className="border border-amber-300 bg-amber-50 px-5 py-3.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 bg-amber-900 text-white font-mono text-[11px] font-semibold tracking-widest uppercase px-2 py-0.5">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Score Threshold Met (≥ 97) · Not Certified</span>
                  </span>
                  <span className="font-mono text-xs text-amber-950 font-medium">
                    A score of 97 alone is insufficient for Rankly Certification.
                  </span>
                </div>
                <div className="text-xs text-amber-900 leading-relaxed">
                  <p className="font-medium text-amber-950">Active certification blockers:</p>
                  <ul className="list-disc list-inside mt-1 space-y-0.5 font-mono text-[11px]">
                    {gateReport.failures.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })()
        ) : null}

        {/* Lower-level diagnostics stay BELOW the score — never a metadata wall
            before it on small screens. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#8C8C94] -mt-2">
          <span>{report.technicalDetails.protocol}</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700">{report.technicalDetails.httpStatus} OK</span>
          <span aria-hidden="true">·</span>
          <span>{report.technicalDetails.responseTimeMs} ms TTFB</span>
        </div>
      </div>
    </header>
  );
}
