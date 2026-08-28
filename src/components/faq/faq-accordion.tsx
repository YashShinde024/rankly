"use client";

import React, { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { HOMEPAGE_FAQS } from "@/content/homepage-faqs";

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" aria-labelledby="faq-section-heading" className="py-24 border-t border-[#EFEFEA]">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            FAQ
          </span>
          <h2 id="faq-section-heading" className="mt-3 text-3xl sm:text-4xl font-light tracking-tight text-[#121214]">
            Frequently asked questions.
          </h2>
        </div>

        {/* Minimal Hairline Accordion */}
        <div className="mt-16 border-t border-[#EFEFEA] divide-y divide-[#EFEFEA]">
          {HOMEPAGE_FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="py-6">
                <h3 className="text-sm font-medium text-[#121214]">
                  <button
                    type="button"
                    onClick={() => toggle(idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-6 text-left cursor-pointer font-inherit"
                  >
                    <span>{faq.q}</span>
                    <span className="text-[#66666E] shrink-0 mt-0.5 font-mono text-xs" aria-hidden="true">
                      {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                </h3>

                <div
                  className={`mt-3 max-w-3xl text-xs sm:text-sm leading-relaxed text-[#66666E] ${
                    isOpen ? "block" : "hidden"
                  }`}
                >
                  <p>{faq.a}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
