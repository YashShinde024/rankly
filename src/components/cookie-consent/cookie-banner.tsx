"use client";

import React from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { useCookieConsent } from "./cookie-provider";
import { CookiePreferencesDialog } from "./cookie-preferences";

/**
 * Full-width horizontal cookie & advertising preferences banner
 * fixed strictly to the bottom of the viewport.
 */
export function CookieBanner() {
  const { isBannerOpen, acceptAll, rejectOptional, openSettings } = useCookieConsent();

  return (
    <>
      {isBannerOpen && (
        <aside
          role="region"
          aria-label="Cookie and advertising consent"
          className="fixed bottom-0 left-0 right-0 z-50 w-full bg-white/95 backdrop-blur-md border-t border-[#EFEFEA] shadow-[0_-4px_24px_rgba(0,0,0,0.06)] animate-in slide-in-from-bottom duration-300"
        >
          <div className="mx-auto max-w-6xl px-6 py-5 sm:py-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            {/* Left Narrative Section */}
            <div className="space-y-2 max-w-3xl">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-600" aria-hidden="true" />
                <h2 className="text-sm sm:text-base font-medium text-[#121214] tracking-tight">
                  Your privacy, your choice.
                </h2>
              </div>
              <p className="text-xs text-[#66666E] leading-relaxed">
                Rankly is a free, ad-supported website intelligence platform. We use essential cookies to
                keep the service running. With your permission, we and our advertising partners may also
                use cookies and similar technologies to measure and personalize advertisements. You will
                continue to see advertisements as part of the free Rankly experience.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-[#8C8C94]">
                <Link
                  href="/legal?tab=privacy"
                  className="underline underline-offset-2 hover:text-[#121214] transition-colors"
                >
                  Privacy Policy
                </Link>
                <span>·</span>
                <Link
                  href="/legal?tab=cookies"
                  className="underline underline-offset-2 hover:text-[#121214] transition-colors"
                >
                  Cookie Policy
                </Link>
                <span>·</span>
                <Link
                  href="/legal?tab=advertising"
                  className="underline underline-offset-2 hover:text-[#121214] transition-colors"
                >
                  Advertising Information
                </Link>
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openSettings}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-[#D4D4D0] bg-white text-[#121214] hover:border-[#121214] transition-colors"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#8C8C94]" />
                <span>Customize Preferences</span>
              </button>

              <button
                type="button"
                onClick={rejectOptional}
                className="inline-flex items-center justify-center px-4 py-2.5 text-xs font-medium border border-[#D4D4D0] bg-white text-[#121214] hover:border-[#121214] transition-colors"
              >
                Reject Optional
              </button>

              <button
                type="button"
                onClick={acceptAll}
                className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium bg-[#121214] text-white hover:bg-black transition-colors"
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Preferences Dialog Component */}
      <CookiePreferencesDialog />
    </>
  );
}
