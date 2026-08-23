"use client";

import React, { useState } from "react";
import { Plus, Minus } from "lucide-react";

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: "What is Rankly?",
    a: "Rankly is a website intelligence platform. It analyzes publicly accessible signals from any website and produces a structured report on how clearly that site performs across three discovery systems: traditional search, answer engines, and generative AI.",
  },
  {
    q: "What is SEO, AEO, and GEO?",
    a: "SEO is search engine optimization — how discoverable your website is in traditional search results. AEO is answer engine optimization — how easily systems can extract clear, direct answers from your content. GEO is generative engine optimization — how well AI systems can understand your entities, context, and trustworthiness. Rankly scores all three.",
  },
  {
    q: "How does Rankly calculate a score?",
    a: "Scores come from deterministic checks against publicly available signals: HTTPS, response timing, canonical tags, robots.txt, sitemaps, metadata, heading structure, schema markup, and more. Every point deduction traces to a specific finding you can inspect. An AI layer explains and prioritizes verified findings — it never invents scores.",
  },
  {
    q: "Do I need an account?",
    a: "No. Your first analysis is free without signing up — just enter a URL. Creating a free account unlocks continued analyses, keeps your full audit history in My Reports, and lets you manage your saved reports.",
  },
  {
    q: "How often can a website be analyzed?",
    a: "Each domain can receive one new public audit every 7 days. This cooldown keeps the analysis fair and prevents abuse. Re-requesting within the window returns the existing report instantly.",
  },
  {
    q: "Does Rankly store my reports?",
    a: "Yes. Every report has a shareable link. Guest reports are treated as expired after 7 days; authenticated accounts keep their full audit history in My Reports according to the current retention policy.",
  },
  {
    q: "How does Rankly analyze a website?",
    a: "Rankly performs read-only fetches of publicly available resources — the page HTML, robots.txt, sitemap.xml, and related public files — then runs deterministic checks against explicit rules. Nothing is injected into your site, no credentials are requested, and your end users are never tracked.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-24 border-t border-[#EFEFEA]">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            FAQ
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight text-[#121214]">
            Frequently asked questions.
          </h2>
        </div>

        {/* Minimal Hairline Accordion (No boxes) */}
        <div className="mt-16 border-t border-[#EFEFEA] divide-y divide-[#EFEFEA]">
          {FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="py-6">
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  className="flex w-full items-start justify-between gap-6 text-left"
                >
                  <span className="text-sm font-normal text-[#121214]">
                    {faq.q}
                  </span>
                  <span className="text-[#66666E] shrink-0 mt-0.5 font-mono text-xs">
                    {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>

                {isOpen && (
                  <p className="mt-3 max-w-3xl text-xs leading-relaxed text-[#66666E]">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
