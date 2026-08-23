"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Search, ChevronDown } from "lucide-react";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  resourceHref,
  type Resource,
  type ResourceCategory,
} from "@/content/resources";

type Tab = ResourceCategory | "all";

/**
 * Interactive Resources explorer — category tabs + search + expandable
 * previews. Lightweight: static data, no fetching, respects reduced motion
 * via CSS-driven framer transitions.
 */
export function ResourcesExplorer({ resources }: { resources: Resource[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (tab !== "all" && r.category !== tab) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.sections.some((s) => s.heading.toLowerCase().includes(q))
      );
    });
  }, [resources, tab, query]);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "all", label: "All" },
    ...CATEGORY_ORDER.map((c) => ({ id: c as Tab, label: CATEGORY_LABELS[c] })),
  ];

  return (
    <div className="mt-12">
      {/* Category navigation — scrollable segmented control on mobile */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div
          role="tablist"
          aria-label="Resource categories"
          className="flex gap-1.5 overflow-x-auto -mx-6 px-6 sm:mx-0 sm:px-0 pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((t) => {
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

        {/* Search — enough resources to justify it */}
        <label className="relative sm:ml-auto block w-full sm:w-64">
          <span className="sr-only">Search resources</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9E9EA4]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search resources…"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 border border-[#E7E7E2] bg-white text-xs text-[#121214] placeholder:text-[#9E9EA4] focus:outline-none focus:border-[#121214]"
          />
        </label>
      </div>

      {/* Resource list — editorial rows, not a giant card grid */}
      <div className="mt-6 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]">
        {filtered.length === 0 ? (
          <p className="py-10 text-sm text-[#66666E]">No resources match that search.</p>
        ) : (
          filtered.map((r) => {
            const isOpen = expanded === `${r.category}/${r.slug}`;
            return (
              <article key={`${r.category}/${r.slug}`} className="group">
                <div className="py-5 flex flex-col gap-2">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
                    <span>{CATEGORY_LABELS[r.category]}</span>
                    <span aria-hidden="true" className="text-[#D4D4D0]">/</span>
                    <span>{r.type}</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-medium leading-snug">
                    <Link href={resourceHref(r)} className="hover:text-[#2563EB] transition-colors">
                      {r.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-[#66666E] leading-relaxed max-w-2xl">{r.description}</p>

                  <div className="mt-2 flex items-center gap-4">
                    <Link
                      href={resourceHref(r)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-[#121214] group-hover:text-[#2563EB] transition-colors"
                    >
                      <span>Open resource</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </Link>
                    <button
                      onClick={() => setExpanded(isOpen ? null : `${r.category}/${r.slug}`)}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors"
                    >
                      <span>{isOpen ? "Hide contents" : "Contents"}</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Expandable preview */}
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <ul className="mt-2 mb-1 border border-[#EFEFEA] bg-white p-4 space-y-2">
                          {r.sections.map((s, i) => (
                            <li key={i} className="text-xs text-[#66666E] flex gap-2">
                              <span className="font-mono text-[#9E9EA4]">{String(i + 1).padStart(2, "0")}</span>
                              <span>{s.heading}</span>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
