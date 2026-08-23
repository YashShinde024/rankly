"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";

/**
 * Final CTA with a functional mini command-bar: the entered domain is handed
 * to the hero via sessionStorage prefill, then smooth-scrolls to the hero
 * form so one submit completes the journey.
 */
export function FinalCta() {
  const [value, setValue] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!v) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    try {
      sessionStorage.setItem("rankly_prefill_url", v);
    } catch {}
    window.scrollTo({ top: 0, behavior: "smooth" });
    // Give the scroll a beat, then focus the hero input for immediate action.
    setTimeout(() => {
      const input = document.getElementById("url-input");
      input?.focus({ preventScroll: true });
    }, 650);
  }

  return (
    <section className="py-24 sm:py-32 border-t border-[#EFEFEA] bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl sm:text-5xl font-light tracking-tight text-[#121214] leading-tight text-balance">
            See what your website is{" "}
            <SpectralEnding>really saying.</SpectralEnding>
          </h2>
          <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed max-w-xl">
            Understand your website&apos;s visibility across Search, Answers, and AI.
          </p>

          <form onSubmit={handleSubmit} className="command-bar flex items-stretch bg-white mt-8 max-w-xl">
            <label htmlFor="cta-url-input" className="sr-only">
              Website URL to audit
            </label>
            <input
              id="cta-url-input"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="yourwebsite.com"
              autoComplete="url"
              spellCheck={false}
              className="w-full bg-transparent px-4 py-3.5 font-mono text-xs sm:text-sm text-[#121214] placeholder:text-[#9E9EA4] focus:outline-none min-h-[48px]"
            />
            <button
              type="submit"
              className="command-submit shrink-0 inline-flex items-center gap-1.5 bg-[#121214] px-5 text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer min-w-[110px] justify-center"
            >
              <span>Analyze</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
          <p className="mt-3 font-mono text-[10px] text-[#8C8C94]">
            One free analysis — no account required for your first report.
          </p>
        </div>
      </div>
    </section>
  );
}
