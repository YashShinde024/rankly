import React from "react";
import { AuthReportPreview } from "@/components/auth/auth-report-preview";

const STEPS = [
  {
    num: "01",
    title: "Enter your website",
    desc: "Any public URL. Rankly normalizes it and validates it is safe to analyze.",
  },
  {
    num: "02",
    title: "Rankly analyzes your visibility signals",
    desc: "Deterministic checks across technical structure, metadata, content, and AI-readiness.",
  },
  {
    num: "03",
    title: "Receive a prioritized intelligence report",
    desc: "Overall and pillar scores, evidence for every finding, and ranked next actions.",
  },
];

export function HowItWorksSection() {
  return (
    <section className="border-t border-[#EFEFEA] py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-14 lg:gap-20 items-center">
          {/* Steps */}
          <div className="min-w-0">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              How the analysis works
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight">
              Three steps to clarity.
            </h2>

            <ol className="mt-10 space-y-0 border-t border-[#EFEFEA]">
              {STEPS.map((s) => (
                <li key={s.num} className="flex items-baseline gap-5 border-b border-[#EFEFEA] py-6">
                  <span className="font-mono text-xs text-[#B9B9B4] shrink-0">{s.num}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-[#121214]">{s.title}</span>
                    <span className="block text-xs text-[#66666E] mt-1 leading-relaxed">{s.desc}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Realistic product preview (illustrative sample data) */}
          <div className="min-w-0 lg:pl-6">
            <AuthReportPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
