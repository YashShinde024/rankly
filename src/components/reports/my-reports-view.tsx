"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Globe,
  FileSearch,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { AuthGateModal } from "@/components/auth/auth-gate-modal";

interface ReportRow {
  auditId: string;
  hostname: string;
  pageTitle: string;
  scores: { overall: number; seo: number; aeo: number; geo: number };
  createdAtMs: number;
}

/** Rows shown initially and appended per "View more" — no infinite scroll. */
const PAGE_SIZE = 15;

function formatDate(ms: number): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ScoreBadge({ label, value }: { label: string; value: number }) {
  const tone =
    value >= 80 ? "text-emerald-700" : value >= 60 ? "text-amber-700" : "text-rose-700";
  return (
    <div className="flex flex-col items-center min-w-[44px]">
      <span className={`font-mono text-sm font-semibold ${tone}`}>{value}</span>
      <span className="font-mono text-[9px] uppercase tracking-wider text-[#9E9EA4]">{label}</span>
    </div>
  );
}

/**
 * Score change vs the PREVIOUS audit of the SAME domain only — unrelated
 * domains are never compared. Null when this is the domain's first report.
 */
function ScoreDelta({ current, previous }: { current: number; previous: number | null }) {
  if (previous === null) return null;
  const delta = current - previous;
  if (delta === 0) {
    return (
      <span
        className="font-mono text-[10px] text-[#8C8C94]"
        aria-label="No change versus the previous audit of this domain"
      >
        ±0
      </span>
    );
  }
  const up = delta > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-[10px] ${
        up ? "text-emerald-700" : "text-rose-700"
      }`}
      aria-label={`${up ? "Up" : "Down"} ${Math.abs(delta)} points versus the previous audit of this domain`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {up ? "+" : ""}
      {delta}
    </span>
  );
}

export function MyReportsView() {
  const { user, loading: authLoading } = useAuth();
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /* ------------------------- history controls ------------------------ */

  const [query, setQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [sortDir, setSortDir] = useState<"newest" | "oldest">("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const load = useCallback(async () => {
    try {
      // authenticatedFetch throws UnauthenticatedError when signed out —
      // the effect already gates on `user`, so this is a safety net.
      const res = await authenticatedFetch("/api/me/reports");
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setReports(data.reports as ReportRow[]);
        setVisibleCount(PAGE_SIZE);
      } else if (res.status === 401) {
        setReports([]); // signed out mid-session — don't show a scary error
      } else {
        setReports([]);
        setLoadError(data?.message || "Your reports could not be loaded.");
      }
    } catch {
      setReports([]);
      setLoadError("Network issue — your reports could not be loaded.");
    }
  }, []);

  useEffect(() => {
    // Mount-time data fetch: all state updates happen after the awaited token
    // resolution, never synchronously during the effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user && reports === null) void load();
  }, [user, reports, load]);

  /**
   * Server returns newest-first (Firestore orderBy + defensive sort).
   * prevByAuditId maps each row to the score of the PRIOR audit of the SAME
   * hostname — computed once from the ordered list; unrelated domains are
   * never compared.
   */
  const previousOverallFor = useMemo(() => {
    const map = new Map<string, number>();
    const prevByAuditId = new Map<string, number | null>();
    for (const r of reports ?? []) {
      prevByAuditId.set(r.auditId, map.has(r.hostname) ? (map.get(r.hostname) as number) : null);
      map.set(r.hostname, r.scores.overall);
    }
    return prevByAuditId;
  }, [reports]);

  const distinctDomains = useMemo(() => {
    const domains = Array.from(new Set((reports ?? []).map((r) => r.hostname).filter(Boolean)));
    return domains.sort((a, b) => a.localeCompare(b));
  }, [reports]);

  /** Deterministic derive: filter → sort → paginate. */
  const filtered = useMemo(() => {
    let rows = reports ?? [];
    if (domainFilter !== "all") rows = rows.filter((r) => r.hostname === domainFilter);
    const q = query.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.hostname.toLowerCase().includes(q) ||
          (r.pageTitle || "").toLowerCase().includes(q)
      );
    }
    const sorted = [...rows];
    if (sortDir === "oldest") sorted.reverse();
    return sorted;
  }, [reports, query, domainFilter, sortDir]);

  const visible = filtered.slice(0, visibleCount);
  const hiddenCount = filtered.length - visible.length;

  /** Headline stats — nothing invented: average appears only at ≥3 reports. */
  const stats = useMemo(() => {
    const rows = reports ?? [];
    if (rows.length === 0) return null;
    const latest = rows[0];
    const best = rows.reduce((a, b) => (b.scores.overall > a.scores.overall ? b : a), rows[0]);
    return {
      total: rows.length,
      latest,
      best,
      average:
        rows.length >= 3
          ? Math.round(rows.reduce((acc, r) => acc + (r.scores.overall || 0), 0) / rows.length)
          : null,
    };
  }, [reports]);

  // Unauthenticated → sign-in prompt
  if (!authLoading && !user) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-5">
        <FileSearch className="h-8 w-8 text-[#C9C9C4] mx-auto" aria-hidden="true" />
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-light tracking-tight">Sign in to view your reports</h1>
          <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed">
            Your Rankly workspace keeps every analysis in one place.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-1">
          <Link
            href="/login?next=/my-reports"
            className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/signup?next=/my-reports"
            className="inline-flex items-center gap-1.5 border border-[#D4D4D0] bg-white px-5 py-2.5 text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  // Loading skeleton
  if (authLoading || (user && reports === null && !loadError)) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading your reports">
        <div className="h-7 w-48 bg-[#EFEFEA] animate-pulse rounded-sm" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border border-[#EFEFEA] bg-white p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-10 w-10 border border-[#EFEFEA] bg-[#FCFCFA] animate-pulse shrink-0" />
                <div className="space-y-2">
                  <div className="h-3.5 w-36 bg-[#EFEFEA] animate-pulse rounded-sm" />
                  <div className="h-2.5 w-24 bg-[#F3F3EF] animate-pulse rounded-sm" />
                </div>
              </div>
              <div className="hidden sm:flex gap-4">
                {[0, 1, 2, 3].map((j) => (
                  <div key={j} className="h-8 w-10 bg-[#F3F3EF] animate-pulse rounded-sm" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* ── YOUR VISIBILITY HISTORY ─────────────────────────────────── */}
      <header className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
            <span className="spectral-dot" aria-hidden="true" />
            Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-light tracking-tight mt-1.5">
            Your visibility <SpectralEnding>history.</SpectralEnding>
          </h1>
        </div>
        <Link
          href="/"
          className="group inline-flex items-center gap-1.5 bg-[#121214] text-white px-4 py-2 text-xs font-medium hover:bg-black transition-colors self-start"
        >
          <span>Analyze a website</span>
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </header>

      {loadError && (
        <div role="alert" className="border border-rose-200 bg-rose-50 p-6 sm:p-8 max-w-xl mx-auto text-center space-y-3">
          <AlertCircle className="h-6 w-6 text-rose-700 mx-auto" aria-hidden="true" />
          <h2 className="font-mono text-xs uppercase tracking-widest text-rose-900">Report history unavailable</h2>
          <p className="text-xs text-rose-800 leading-relaxed">Your reports could not be loaded.</p>
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              setReports(null);
              void load();
            }}
            className="min-h-[44px] px-6 border border-rose-300 bg-white text-rose-900 text-xs font-medium hover:border-rose-400 transition-colors"
          >
            Try again
          </button>
        </div>
      )}

      {/* Empty archive — only truthful after a query that actually ran */}
      {reports !== null && reports.length === 0 && !loadError && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="border border-dashed border-[#D4D4D0] bg-white p-12 text-center space-y-4 max-w-md mx-auto"
        >
          <Globe className="h-7 w-7 text-[#C9C9C4] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[#121214]">Your audit archive is empty</h2>
            <p className="text-xs text-[#66666E] leading-relaxed">
              Run your first analysis to start building your history.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors"
          >
            <span>Analyze a website →</span>
          </Link>
        </motion.div>
      )}

      {reports !== null && reports.length > 0 && !loadError && stats && (
        <>
          <section aria-label="History summary" className="grid grid-cols-2 gap-px border border-[#EFEFEA] bg-[#EFEFEA] sm:grid-cols-4">
            <div className="bg-white p-4">
              <p className="font-mono text-[9px] uppercase tracking-widest text-[#8C8C94]">Reports</p>
              <p className="mt-1 font-mono text-xl text-[#121214]">{stats.total}</p>
            </div>
            <div className="bg-white p-4 min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-widest text-[#8C8C94]">Latest</p>
              <p className="mt-1 text-xs text-[#121214] truncate">{stats.latest.hostname}</p>
              <p className="mt-0.5 font-mono text-[10px] text-[#8C8C94]">{formatDate(stats.latest.createdAtMs)}</p>
            </div>
            <div className="bg-white p-4">
              <p className="font-mono text-[9px] uppercase tracking-widest text-[#8C8C94]">Best score</p>
              <p className="mt-1 font-mono text-xl text-emerald-700">{stats.best.scores.overall}</p>
              <p className="mt-0.5 text-[10px] text-[#8C8C94] truncate">{stats.best.hostname}</p>
            </div>
            <div className="bg-white p-4">
              <p className="font-mono text-[9px] uppercase tracking-widest text-[#8C8C94]">Average</p>
              <p className="mt-1 font-mono text-xl text-[#121214]">{stats.average ?? "—"}</p>
              <p className="mt-0.5 text-[10px] text-[#8C8C94]">{stats.average === null ? "Available after 3 reports" : "Across all reports"}</p>
            </div>
          </section>

          <section className="space-y-4" aria-label="Report history">
            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="sr-only" htmlFor="report-search">Search reports by domain</label>
              <input
                id="report-search"
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE); }}
                placeholder="Search by domain"
                className="min-h-[44px] flex-1 border border-[#D4D4D0] bg-white px-3 text-sm text-[#121214] outline-none focus:border-[#121214]"
              />
              <label className="sr-only" htmlFor="report-domain">Filter by domain</label>
              <select
                id="report-domain"
                value={domainFilter}
                onChange={(event) => { setDomainFilter(event.target.value); setVisibleCount(PAGE_SIZE); }}
                className="min-h-[44px] border border-[#D4D4D0] bg-white px-3 text-xs text-[#121214] outline-none focus:border-[#121214]"
              >
                <option value="all">All domains</option>
                {distinctDomains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
              </select>
              <button
                type="button"
                onClick={() => { setSortDir((current) => current === "newest" ? "oldest" : "newest"); setVisibleCount(PAGE_SIZE); }}
                className="min-h-[44px] border border-[#D4D4D0] bg-white px-4 text-xs text-[#121214] hover:border-[#121214]"
              >
                {sortDir === "newest" ? "Newest first" : "Oldest first"}
              </button>
            </div>

            {visible.length === 0 ? (
              <p className="border border-dashed border-[#D4D4D0] p-8 text-center text-xs text-[#66666E]">No reports match these filters.</p>
            ) : (
              <ul className="space-y-3">
                {visible.map((report, index) => (
                  <motion.li
                    key={report.auditId}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: Math.min(index * 0.03, 0.18) }}
                    className="border border-[#EFEFEA] bg-white p-4 sm:p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#EFEFEA] bg-[#FCFCFA]">
                          <Globe className="h-[18px] w-[18px] text-[#8C8C94]" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-mono text-sm text-[#121214]">{report.hostname}</p>
                          <p className="mt-0.5 text-[11px] text-[#8C8C94]">{formatDate(report.createdAtMs)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-5 border-t border-[#F3F3EF] pt-3 sm:border-0 sm:pt-0">
                        <div className="flex flex-col items-center min-w-[44px]">
                          <ScoreBadge label="Overall" value={report.scores.overall} />
                          <ScoreDelta current={report.scores.overall} previous={previousOverallFor.get(report.auditId) ?? null} />
                        </div>
                        <ScoreBadge label="SEO" value={report.scores.seo} />
                        <ScoreBadge label="AEO" value={report.scores.aeo} />
                        <ScoreBadge label="GEO" value={report.scores.geo} />
                        <Link
                          href={`/audit/${encodeURIComponent(report.auditId)}`}
                          className="ml-auto inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#121214] underline underline-offset-4 hover:text-[#2563EB]"
                        >
                          View report <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </ul>
            )}
            {hiddenCount > 0 && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="min-h-[44px] border border-[#D4D4D0] bg-white px-5 text-xs font-medium text-[#121214] hover:border-[#121214]"
                >
                  View {Math.min(PAGE_SIZE, hiddenCount)} more
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <AuthGateModal open={false} onClose={() => {}} />
    </div>
  );
}
