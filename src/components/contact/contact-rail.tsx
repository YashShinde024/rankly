import React from "react";
import { ArrowUpRight, Bug, Briefcase, LifeBuoy, MessageSquare } from "lucide-react";
import { NYXEN_SOCIALS, NYXEN_SUPPORT_URL, HeartSupportIcon } from "@/components/ui/social-icons";

/**
 * Editorial left rail: what you can contact Rankly about, plus the Nyxen
 * connection and quick-support path. The interactive form lives in the
 * right column (ContactForm).
 */

const PURPOSES = [
  {
    Icon: MessageSquare,
    k: "General",
    desc: "Product questions and feedback",
    category: "general",
  },
  {
    Icon: Bug,
    k: "Bugs",
    desc: "Something broken or not behaving as expected?",
    category: "issue",
  },
  {
    Icon: Briefcase,
    k: "Business",
    desc: "Collaboration and opportunities",
    category: "business",
  },
  {
    Icon: LifeBuoy,
    k: "Support",
    desc: "Need help with Rankly?",
    category: "idea",
  },
];

export function ContactRail() {
  return (
    <aside className="space-y-8 lg:sticky lg:top-24">
      {/* Purposes */}
      <div className="border-t border-[#EFEFEA]">
        {PURPOSES.map((p) => (
          <div key={p.k} className="flex items-start gap-4 py-4 border-b border-[#EFEFEA]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#EFEFEA] bg-white text-[#121214]">
              <p.Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="min-w-0 pt-0.5">
              <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#121214]">
                {p.k}
              </span>
              <span className="block text-xs text-[#66666E] mt-0.5 leading-relaxed">{p.desc}</span>
            </span>
          </div>
        ))}
      </div>

      {/* Quick support */}
      <a
        href={NYXEN_SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Need quick support? Support Rankly (opens in a new tab)"
        className="group flex items-center justify-between gap-3 border border-[#EFEFEA] bg-white px-4 py-3.5 hover:border-[#D4D4D0] transition-colors"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <HeartSupportIcon className="h-4 w-4 text-rose-500 shrink-0 group-hover:scale-110 transition-transform" />
          <span className="min-w-0">
            <span className="block text-xs font-medium text-[#121214]">Need quick support?</span>
            <span className="block text-[11px] text-[#8C8C94]">Support Rankly →</span>
          </span>
        </span>
      </a>

      {/* Nyxen connection */}
      <div className="border border-[#EFEFEA] bg-white p-5 space-y-3 relative overflow-hidden">
        <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-50" />
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-[#121214]">RANKLY</span>
          <span className="text-[#D4D4D0]" aria-hidden="true">×</span>
          <span className="font-mono text-xs font-semibold uppercase tracking-widest">Nyxen</span>
        </div>
        <p className="text-[11px] text-[#66666E] leading-relaxed">
          A product by Nyxen —{" "}
          <a
            href="https://nyxen.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-[#121214] underline underline-offset-2 hover:decoration-violet-600"
          >
            nyxen.in
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </p>
        <div className="flex items-center gap-2 pt-1">
          {NYXEN_SOCIALS.map(({ href, label, Icon }) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="flex h-9 w-9 items-center justify-center border border-[#EFEFEA] bg-white text-[#8C8C94] hover:text-[#121214] hover:border-[#D4D4D0] transition-colors"
            >
              <Icon />
            </a>
          ))}
        </div>
      </div>
    </aside>
  );
}