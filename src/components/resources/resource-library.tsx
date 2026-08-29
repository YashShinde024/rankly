"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Search, Video, ShieldCheck, BookOpen, Wrench, Sparkles, Layers } from "lucide-react";
import {
  filterLibrary,
  LIBRARY_CATEGORIES,
  libraryHref,
  RESOURCE_LIBRARY,
  type LibraryCategory,
  type LibraryResource,
  type LibraryTrust,
} from "@/content/resource-library";
import { parseUxPreferences, UX_PREFERENCES_COOKIE } from "@/lib/ux-preferences";

/** Resources revealed per "View more" click — never auto-loading on scroll. */
const PAGE_SIZE = 8;

export function SourceMark({ mark }: { mark: LibraryResource["mark"] }) {
  const cls = "h-4 w-4 text-[#66666E]";
  switch (mark) {
    case "google-search":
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
    case "youtube":
      return <VideoMark />;
    case "moz":
      return <MozMark />;
    case "ietf":
      return <IetfMark />;
    case "ogp":
      return <OgpMark />;
    default:
      return <GlobeMark />;
  }
}

/* Lightweight inline marks — consistent, local, no external logo requests. */
function NyxenMark() {
  return (
    <Image
      src="/branding/nyxen-logo.png"
      alt="Nyxen"
      width={48}
      height={16}
      draggable={false}
      className="h-3.5 w-auto max-w-[28px] object-contain select-none"
    />
  );
}

function RanklyDot() {
  return (
    <Image
      src="/branding/rankly-mark.png"
      alt="Rankly"
      width={16}
      height={16}
      draggable={false}
      className="h-4 w-4 object-contain select-none"
    />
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

function VideoMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4 text-red-600" aria-hidden="true">
      <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
      <path d="M6.5 6.2v3.6L9.8 8 6.5 6.2z" fill="currentColor" />
    </svg>
  );
}

function MozMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" className="h-4 w-4 text-blue-600" aria-hidden="true">
      <path d="M2 13V3l4 6 4-6v10M14 8h-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IetfMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4 text-neutral-700" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="1" />
      <path d="M5 5h6M8 5v6M5 11h6" strokeLinecap="round" />
    </svg>
  );
}

function OgpMark() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-4 w-4 text-emerald-600" aria-hidden="true">
      <circle cx="8" cy="8" r="5" />
      <circle cx="8" cy="8" r="1.5" />
      <path d="M8 3v2M8 11v2M3 8h2M11 8h2" strokeLinecap="round" />
    </svg>
  );
}


function TrustBadge({ trust }: { trust: LibraryTrust }) {
  const badgeStyles: Record<LibraryTrust, { text: string; bg: string; icon: React.ReactNode }> = {
    OFFICIAL: {
      text: "text-blue-700 border-blue-200 bg-blue-50/50",
      bg: "OFFICIAL",
      icon: <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />,
    },
    STANDARD: {
      text: "text-emerald-700 border-emerald-200 bg-emerald-50/50",
      bg: "STANDARD",
      icon: <Layers className="h-2.5 w-2.5" aria-hidden="true" />,
    },
    EDUCATIONAL: {
      text: "text-amber-700 border-amber-200 bg-amber-50/50",
      bg: "EDUCATIONAL",
      icon: <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />,
    },
    TOOL: {
      text: "text-neutral-700 border-neutral-200 bg-neutral-50",
      bg: "TOOL",
      icon: <Wrench className="h-2.5 w-2.5" aria-hidden="true" />,
    },
    VIDEO: {
      text: "text-red-700 border-red-200 bg-red-50/50",
      bg: "VIDEO",
      icon: <Video className="h-2.5 w-2.5" aria-hidden="true" />,
    },
    "FIRST-PARTY": {
      text: "text-violet-700 border-violet-200 bg-violet-50/50",
      bg: "FIRST-PARTY",
      icon: <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />,
    },
  };

  const conf = badgeStyles[trust] ?? badgeStyles.OFFICIAL;

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 border ${conf.text}`}
    >
      {conf.icon}
      <span>{conf.bg}</span>
    </span>
  );
}

export function ResourceLibrary() {
  const reducedMotion = useReducedMotion();
  const savedCategory = useSyncExternalStore<LibraryCategory | "all">(
    () => () => {},
    () => parseUxPreferences(document.cookie.split("; ").find((entry) => entry.startsWith(`${UX_PREFERENCES_COOKIE}=`))?.split("=").slice(1).join("=")).resourceView ?? "all",
    () => "all"
  );
  const [selectedCategory, setSelectedCategory] = useState<LibraryCategory | "all" | null>(null);
  const category = selectedCategory ?? savedCategory;
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => filterLibrary(RESOURCE_LIBRARY, category, query),
    [category, query]
  );

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visible.length;
  const allShown = remaining <= 0;

  const resetReveal = (next: { category?: LibraryCategory | "all"; query?: string }) => {
    if (next.category !== undefined) {
      setSelectedCategory(next.category);
      void fetch("/api/ux-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceView: next.category }),
      });
    }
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

      {/* Dedicated Category Introductions */}
      {category === "aeo" && (
        <div className="mt-6 border border-[#EFEFEA] bg-white p-5 space-y-1.5">
          <div className="font-mono text-xs uppercase tracking-wider text-violet-700 font-semibold">
            Answer Engine Optimization (AEO)
          </div>
          <p className="text-xs sm:text-sm text-[#3B3B40] leading-relaxed">
            A curated set of foundational resources for understanding clear questions, answer-ready content,
            semantic HTML hierarchy, and machine-readable documents.
          </p>
        </div>
      )}

      {category === "geo" && (
        <div className="mt-6 border border-[#EFEFEA] bg-white p-5 space-y-1.5">
          <div className="font-mono text-xs uppercase tracking-wider text-violet-700 font-semibold">
            Generative Visibility (GEO)
          </div>
          <p className="text-xs sm:text-sm text-[#3B3B40] leading-relaxed">
            Resources covering entity resolution, Schema.org vocabulary, organization identity, author attribution,
            and semantic context for Large Language Model RAG pipelines.
          </p>
        </div>
      )}

      {/* Result metadata — quiet, monospace */}
      <p aria-live="polite" className="mt-5 font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
        Showing {visible.length} of {filtered.length} resource{filtered.length === 1 ? "" : "s"}
      </p>

      {/* Editorial index rows */}
      <ul className="mt-3 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]" aria-label="Resource library">
        {filtered.length === 0 ? (
          <li className="py-10 space-y-3">
            <p className="text-sm text-[#66666E]">No resources found matching your query.</p>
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
                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                    <span className="text-sm font-medium leading-snug group-hover:text-[#2563EB] transition-colors break-words">
                      {r.title}
                    </span>
                    <TrustBadge trust={r.trust} />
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

      {/* Deterministic "View more" */}
      {!allShown && (
        <div className="mt-8 text-center">
          <button
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="inline-flex items-center gap-2 min-h-[44px] px-6 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
          >
            <span>View {Math.min(remaining, PAGE_SIZE)} more resources</span>
            <span className="font-mono text-[10px] text-[#8C8C94]">({remaining} remaining)</span>
          </button>
        </div>
      )}
    </div>
  );
}
