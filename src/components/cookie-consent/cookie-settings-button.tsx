"use client";

import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { useCookieConsent } from "./cookie-provider";

export function CookieSettingsButton({ className = "" }: { className?: string }) {
  const { openSettings } = useCookieConsent();

  return (
    <button
      type="button"
      onClick={openSettings}
      className={`inline-flex items-center gap-1.5 hover:text-[#121214] transition-colors cursor-pointer text-left ${className}`}
    >
      <SlidersHorizontal className="h-3 w-3 opacity-60" aria-hidden="true" />
      <span>Cookie Settings</span>
    </button>
  );
}

