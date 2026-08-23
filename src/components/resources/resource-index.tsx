"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  resourceHref,
  RESOURCES,
} from "@/content/resources";
import { EXTERNAL_RESOURCES } from "@/content/directory";

/**
 * Unified resource index: Rankly-authored guides/checklists (internal
 * detail pages) + the curated external directory (outbound links).
 *
 * Tabs: ALL / SEO / AEO / GEO / TOOLS / GUIDES / CHECKLISTS.
 * Search filters title/description/source/tags — purely client-side over
 * static data. No runtime fetching.
 */

type Tab = "all" | "seo" | "aeo" | "geo" | "tools" | "guides" | "checklists";

interface Entry {
  id: string;
  kind: "rankly" | "external";
  category: "seo" | "aeo" | "geo" | "tool";
  typeLabel: string;
  type: string;
  title: string;
  description: string;
  href: string;
  external: boolean;
  source: string;
  freeLabel?: string;
  tags: string[];
}

const catLabel = (c: Entry["category"]) =>
  c === "tool" ? "TOOL" : CATEGORY_LABELS[c];

const RANKLY_ENTRIES: Entry[] = RESOURCES.map((r) => ({
  id: r.slug,
  kind: "rankly",
  category: r.category,
  typeLabel: `${catLabel(r.category)} / ${r.type.toUpperCase()}`,
  type: r.type,
  title: r.title,
  description: r.description,
  href: resourceHref(r),
  external: false,
  source: "Rankly",
  tags: [CATEGORY_LABELS[r.category], r.type],
}));

const EXTERNAL_ENTRIES: Entry[] = EXTERNAL_RESOURCES.map((d) => ({
  id: d.id,
  kind: "external",
  category: d.category,
  typeLabel: `${catLabel(d.category)} / ${d.type}`,
  type: d.type,
  title: d.title,
  description: d.description,
  href: d.url,
  external: true,
  source: d.source,
  freeLabel: d.freeLabel,
  tags: [...d.tags, d.source],
}));

const ALL_ENTRIES = [...RANKLY_ENTRIES, ...EXTERNAL_ENTRIES];

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "all", label: "All" },
  ...CATEGORY_ORDER.map((c) => ({ id: c as Tab, label: CATEGORY_LABELS[c] })),
  { id: "tools", label: "Tools" },
  { id: "guides", label: "Guides" },
  { id: "checklists", label: "Checklists" },
];

function matchTab(e: Entry, tab: Tab): boolean {
  switch (tab) {
    case "all":
      return true;
    case "seo":
    case "aeo":
    case "geo":
      return e.category === tab;
    case "tools":
      return e.type === "FREE TOOL";
    case "guides":
      return e.type === "Guide" || e.type === "OFFICIAL GUIDE";
    case "checklists":
      return e.type === "Checklist";
  }
}

export function ResourceIndex() {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_ENTRIES.filter((e) => {
      if (!matchTab(e, tab)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [tab, query]);

  return (
    <div className="mt-12">
      {/* Category navigation — scrollable segmented control */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div
          role="tablist"
          aria-label="Resource categories"
          className="flex gap-1.5 overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0 pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`shrink-0 min-h-[44px] px-4 py-2 border text-xs font-mono tracking-wide transition-colors ${
                  active
                    ? "border-[#121214] bg-[#121214] text-white"
                    : "border-[#E7E7E2] bg-white text-[#66666E] hover:border-[#B9B9B4] hover:text-[#121214]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <label className="relative sm:ml-auto block w-full sm:w-64">
          <span className="sr-only">Search resources</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9E9EA4]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder="Search resources…"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 border border-[#E7E7E2] bg-white text-xs text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
          />
        </label>
      </div>

      {/* Editorial index — thin-divided rows, not a card grid */}
      <div className="mt-8 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]">
        {filtered.length === 0 ? (
          <p className="py-10 text-sm text-[#66666E]" role="status">
            No resources match that search.
          </p>
        ) : (
          filtered.map((e) => {
            const inner = (
              <>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
                  {e.typeLabel}
                </span>
                <span className="mt-1.5 flex items-center justify-between gap-3 min-w-0">
                  <span className="min-w-0">
                    <span className="block text-base font-medium leading-snug group-hover:text-[#2563EB] transition-colors break-words">
                      {e.title}
                    </span>
                    <span className="block text-xs text-[#8C8C94] mt-0.5">
                      {e.source}
                      {e.freeLabel ? ` · ${e.freeLabel}` : ""}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`shrink-0 ${e.external ? "text-[#B9B9B4]" : "text-[#121214]"} transition-all group-hover:text-[#2563EB]`}
                  >
                    {e.external ? (
                      <ArrowUpRight className="h-4 w-4" />
                    ) : (
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                    )}
                  </span>
                </span>
                <span className="block mt-1.5 text-sm text-[#66666E] leading-relaxed max-w-2xl">
                  {e.description}
                </span>
              </>
            );

            const shell =
              "group block w-full text-left py-6 px-1 hover:bg-white focus:outline-none focus-visible:bg-white transition-colors";

            return e.external ? (
              <a key={`x-${e.id}`} href={e.href} target="_blank" rel="noopener noreferrer" className={shell}>
                {inner}
              </a>
            ) : (
              <Link key={`r-${e.id}`} href={e.href} className={shell}>
                {inner}
              </Link>
            );
          })
        )}
      </div>
      <p className="mt-4 text-[11px] text-[#9E9EA4] font-mono">
        {filtered.length} resource{filtered.length === 1 ? "" : "s"} · external entries open in a new tab · all free or free-tier
      </p>
    </div>
  );
}
