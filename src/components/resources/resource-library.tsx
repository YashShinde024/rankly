"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import {
  filterLibrary,
  LIBRARY_CATEGORIES,
  libraryHref,
  RESOURCE_LIBRARY,
  type LibraryCategory,
  type LibraryResource,
} from "@/content/resource-library";

/** Resources revealed per "View more" click — never auto-loading on scroll. */
const PAGE_SIZE = 6;

function SourceMark({ mark }: { mark: LibraryResource["mark"] }) {
  const cls = "h-4 w-4 text-[#66666E]";
  switch (mark) {
    case "google-search":
      return <Search className={cls} aria-hidden="true" />;
    case "search-console":
      return <Search className={cls} aria-hidden="true" />;
    case "bing":
      return <GlobeMark />;
    case "schema":
      return <BracesMark />;
    case "chrome":
      return <GaugeMark />;
    case "w3c":
      return <StandardsMark />;
    case "wave":
      return <AccessibilityIcon />;
    case "mdn":
      return <BookMark />;
    case "rankly":
      return <RanklyDot />;
    case "nyxen":
      return <NyxenMark />;
  }
}

/* Lightweight inline marks — consistent, local, no external logo requests. */
function NyxenMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" className="h-4 w-4 text-violet-600" aria-hidden="true">
      <path d="M3 13V3l10 10V3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function GlobeMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <circle cx="8" cy="8" r="6.4" />
      <path d="M1.6 8h12.8M8 1.6c-4 3.5-4 9.3 0 12.8 4-3.5 4-9.3 0-12.8Z" />
    </svg>
  );
}
function BracesMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <path d="M6 2c-2 0-2 2.5-2 4s0 3-2 3c2 0 2 1.5 2 3s0 4 2 4M10 2c2 0 2 2.5 2 4s0 3 2 3c-2 0-2 1.5-2 3s0 4-2 4" />
    </svg>
  );
}
function GaugeMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <path d="M2 11a6 6 0 1 1 12 0" />
      <path d="M8 11 10.8 6.4" strokeLinecap="round" />
      <circle cx="8" cy="11" r="1" />
    </svg>
  );
}
function StandardsMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <rect x="2.5" y="3" width="11" height="10" rx="0.5" />
      <path d="M2.5 6h11M5.5 3v10" />
    </svg>
  );
}
function AccessibilityIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <circle cx="8" cy="3.2" r="1.4" />
      <path d="M2.8 6h10.4M8 6v4m0 0-2.2 4M8 10l2.2 4" strokeLinecap="round" />
    </svg>
  );
}
function BookMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4" aria-hidden="true">
      <path d="M8 3.5C7 2.6 5.4 2.2 2.5 2.4v10.2c2.9-.2 4.5.2 5.5 1.1 1-.9 2.6-1.3 5.5-1.1V2.4C10.6 2.2 9 2.6 8 3.5Zv10.2" />
    </svg>
  );
}
function RanklyDot() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 w-3 rounded-full bg-gradient-to-br from-blue-500 via-violet-500 to-pink-500"
    />
  );
}

export function ResourceLibrary() {
  const reducedMotion = useReducedMotion();
  const [category, setCategory] = useState<LibraryCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => filterLibrary(RESOURCE_LIBRARY, category, query),
    [category, query]
  );

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visible.length;
  const allShown = remaining <= 0;
  // A new filter/search restarts the reveal — deterministic and expected.
  const resetReveal = (next: { category?: LibraryCategory | "all"; query?: string }) => {
    if (next.category !== undefined) setCategory(next.category);
    if (next.query !== undefined) setQuery(next.query);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div>
      {/* Filters + search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div
          role="tablist"
          aria-label="Filter resources by category"
          className="flex gap-1.5 overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0 pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {LIBRARY_CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                role="tab"
                aria-selected={active}
                onClick={() => resetReveal({ category: c.id })}
                className={`shrink-0 min-h-[44px] px-3.5 py-2 border text-xs font-mono tracking-wide transition-colors ${
                  active
                    ? "border-[#121214] bg-[#121214] text-white"
                    : "border-[#E7E7E2] bg-white text-[#66666E] hover:border-[#B9B9B4] hover:text-[#121214]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <label className="relative block w-full sm:w-64 sm:ml-auto">
          <span className="sr-only">Search resources</span>
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9E9EA4]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => resetReveal({ query: e.target.value })}
            placeholder="Search resources…"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 border border-[#E7E7E2] bg-white text-xs text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
          />
        </label>
      </div>

      {/* Result metadata — quiet, monospace */}
      <p aria-live="polite" className="mt-4 font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
        Showing {visible.length} of {filtered.length} resource{filtered.length === 1 ? "" : "s"}
      </p>

      {/* Editorial index rows */}
      <ul className="mt-3 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]" aria-label="Resource library">
        {filtered.length === 0 ? (
          <li className="py-10 space-y-3">
            <p className="text-sm text-[#66666E]">No resources in this category yet.</p>
            <button
              onClick={() => resetReveal({ category: "all", query: "" })}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
            >
              Browse all resources
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        ) : (
          visible.map((r, i) => {
            const offSite = r.url.startsWith("http");
            const row = (
              <>
                {/* Source mark */}
                <span className="shrink-0 flex items-center justify-center h-8 w-8 border border-[#EFEFEA] bg-white">
                  <SourceMark mark={r.mark} />
                </span>

                {/* Identity + description */}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                    <span className="text-sm font-medium leading-snug group-hover:text-[#2563EB] transition-colors break-words">
                      {r.title}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-widest text-[#9E9EA4] break-words">
                      {r.type} · {r.freeStatus}
                    </span>
                  </span>
                  <span className="block mt-1 text-xs text-[#66666E] leading-relaxed max-w-2xl break-words">
                    {r.description}
                  </span>
                  <span className="block mt-1 font-mono text-[10px] text-[#8C8C94] truncate">
                    {r.source}
                  </span>
                </span>

                {/* Action — off-site entries show the external affordance */}
                <span
                  aria-hidden="true"
                  className="hidden sm:block shrink-0 self-center text-[#C9C9C4] transition-all group-hover:text-[#2563EB]"
                >
                  {offSite ? (
                    <ArrowUpRight className="h-4 w-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  ) : (
                    <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                  )}
                </span>
              </>
            );

            const shell =
              "group flex items-start sm:items-center gap-4 w-full px-2 -mx-2 py-5 text-left hover:bg-white focus:outline-none focus-visible:bg-white transition-colors";

            return (
              <motion.li
                key={r.id}
                initial={false}
                animate={
                  i >= visibleCount - PAGE_SIZE && !reducedMotion
                    ? { opacity: [0, 1], y: [6, 0] }
                    : { opacity: 1, y: 0 }
                }
                transition={{ duration: 0.25, ease: "easeOut" }}
              >
                <Link href={libraryHref(r)} className={shell}>
                  {row}
                </Link>
              </motion.li>
            );
          })
        )}
      </ul>

      {/* View more — explicit clicks only, appends in place (no scroll jump,
          no URL change, no reload). */}
      {!allShown && filtered.length > 0 && (
        <div className="mt-6 flex justify-center">
          <button
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="inline-flex items-center gap-2 min-h-[44px] px-6 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
          >
            View {Math.min(PAGE_SIZE, remaining)} more resource{remaining === 1 ? "" : "s"}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      {allShown && filtered.length > PAGE_SIZE && (
        <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]" role="status">
          All resources shown
        </p>
      )}
    </div>
  );
}
