"use client";

import React, { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, Check, X } from "lucide-react";
import { useCookieConsent } from "./cookie-provider";
import { COOKIE_CATEGORIES, type CookieCategory } from "./cookie-consent-config";

/**
 * Accessible Modal dialog for granular cookie and advertising tracking choices.
 */
export function CookiePreferencesDialog() {
  const { isSettingsOpen } = useCookieConsent();
  if (!isSettingsOpen) return null;
  return <CookiePreferencesDialogContent />;
}

function CookiePreferencesDialogContent() {
  const { consent, closeSettings, saveCustomPreferences, acceptAll, rejectOptional } =
    useCookieConsent();

  const [prefs, setPrefs] = useState({
    preferences: consent?.preferences ?? false,
    analytics: consent?.analytics ?? false,
    advertising: consent?.advertising ?? false,
  });

  const handleToggle = (cat: Exclude<CookieCategory, "essential">) => {
    setPrefs((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleSave = () => {
    saveCustomPreferences(prefs);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] bg-white border border-[#EFEFEA] shadow-2xl flex flex-col justify-between overflow-hidden">
        {/* Top Header */}
        <div className="p-6 border-b border-[#EFEFEA] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-violet-700" />
            <h2 id="cookie-settings-title" className="text-base font-medium text-[#121214]">
              Cookie &amp; Advertising Preferences
            </h2>
          </div>
          <button
            type="button"
            onClick={closeSettings}
            aria-label="Close preferences dialog"
            className="p-1.5 text-[#8C8C94] hover:text-[#121214] hover:bg-[#F5F5F0] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Categories List */}
        <div className="p-6 overflow-y-auto space-y-6 divide-y divide-[#EFEFEA]">
          <p className="text-xs text-[#66666E] leading-relaxed">
            Manage your consent preferences for cookies and tracking technologies. Essential cookies
            enable secure authentication and site functionality and cannot be disabled. Learn more in our{" "}
            <Link
              href="/legal?tab=cookies"
              onClick={closeSettings}
              className="text-violet-700 underline underline-offset-2 hover:text-violet-900"
            >
              Cookie Policy
            </Link>
            .
          </p>

          {COOKIE_CATEGORIES.map((cat) => {
            const isEssential = cat.id === "essential";
            const isEnabled = isEssential ? true : prefs[cat.id as "preferences" | "analytics" | "advertising"];

            return (
              <div key={cat.id} className="pt-5 first:pt-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#121214]">{cat.name}</span>
                      {isEssential && (
                        <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 border border-emerald-200 bg-emerald-50 text-emerald-700">
                          Always Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#66666E] leading-relaxed max-w-lg">
                      {cat.description}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1.5">
                      {cat.examples.map((ex) => (
                        <span
                          key={ex}
                          className="font-mono text-[9px] text-[#8C8C94] bg-[#F5F5F0] px-1.5 py-0.5"
                        >
                          {ex}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div className="shrink-0 pt-0.5">
                    {isEssential ? (
                      <div className="h-6 w-11 rounded-full bg-emerald-600 flex items-center justify-end px-1 opacity-80 cursor-not-allowed">
                        <Check className="h-3 w-3 text-white" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        onClick={() => handleToggle(cat.id as "preferences" | "analytics" | "advertising")}
                        className={`h-6 w-11 rounded-full transition-colors relative flex items-center px-0.5 ${
                          isEnabled ? "bg-violet-700" : "bg-[#D4D4D0]"
                        }`}
                      >
                        <span
                          className={`h-5 w-5 rounded-full bg-white transition-transform ${
                            isEnabled ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-[#EFEFEA] bg-[#FAFAF8] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={rejectOptional}
              className="w-full sm:w-auto px-4 py-2 text-xs font-medium border border-[#D4D4D0] bg-white text-[#121214] hover:border-[#121214] transition-colors"
            >
              Reject Optional
            </button>
            <button
              type="button"
              onClick={acceptAll}
              className="w-full sm:w-auto px-4 py-2 text-xs font-medium border border-[#D4D4D0] bg-white text-[#121214] hover:border-[#121214] transition-colors"
            >
              Accept All
            </button>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full sm:w-auto px-6 py-2 text-xs font-medium bg-[#121214] text-white hover:bg-black transition-colors"
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
