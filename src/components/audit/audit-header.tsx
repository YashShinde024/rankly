"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Download, Link2, Check, ArrowUpRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { SeoAuditReport } from "@/types/audit";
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

export function AuditHeader({ report, activeTab = "overview", isNewlyOnboarded = false, analyzedAt }: AuditHeaderProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { getIdToken } = useAuth();

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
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
    if (downloading) return;
    setDownloading(true);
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
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Couldn't generate the audit document. Please try again.");
    } finally {
      setDownloading(false);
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
              disabled={downloading}
              className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-3.5 py-1.5 text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
              title="Download print-ready audit document"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? "Preparing…" : "Export PDF"}</span>
            </button>

            <button
              onClick={handleCopyLink}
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

        {/* Export error strip — reserved-height-free inline feedback */}
        {exportError && (
          <div
            role="alert"
            className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex items-start gap-2"
          >
            <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
            <span>{exportError}</span>
          </div>
        )}

        {/* Domain Title & Real Measured Diagnostics */}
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

            {/* Factual Audit Metadata Strip */}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#66666E]">
              <span>Scanned {analyzedLabel}</span>
              <span>·</span>
              <span>{report.technicalDetails.protocol}</span>
              <span>·</span>
              <span className="text-emerald-700">{report.technicalDetails.httpStatus} OK</span>
              <span>·</span>
              <span>{report.technicalDetails.responseTimeMs} ms TTFB</span>
            </div>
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
      </div>
    </header>
  );
}
