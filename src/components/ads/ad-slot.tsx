"use client";

import React, { useEffect, useRef, useState } from "react";
import { AD_UNITS, type AdSlotType } from "@/lib/ads/ad-config";
import { renderAdsterraUnit } from "@/lib/ads/ad-loader";
import { useAdContext } from "./ad-provider";
import { AdPlaceholder } from "./ad-placeholder";

export interface AdSlotProps {
  slotType: AdSlotType;
  label?: string;
  className?: string;
  /**
   * Optional manual override to force enable or disable for this slot.
   */
  enabled?: boolean;
  /**
   * Root margin for IntersectionObserver lazy loading. Default is 250px so ads load
   * slightly before scrolling into view.
   */
  rootMargin?: string;
}

/**
 * Reusable advertising container:
 * - Lazy loads using IntersectionObserver when within 250px of viewport.
 * - Reserves exact publisher dimensions to prevent CLS.
 * - Displays subtle uppercase "SPONSORED" or "ADVERTISEMENT" badge.
 * - Respects route exclusions and global disabled state.
 */
export function AdSlot({
  slotType,
  label = "ADVERTISEMENT",
  className = "",
  enabled = true,
  rootMargin = "250px",
}: AdSlotProps) {
  const context = useAdContext();
  const config = AD_UNITS[slotType];
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(() => {
    // If IntersectionObserver is unavailable (e.g. older environments or SSR),
    // default to immediately visible.
    return typeof IntersectionObserver === "undefined";
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [diagnosticState, setDiagnosticState] = useState<string>("init");

  const shouldRender = context.enabled && context.isPermitted && enabled && !hasError;

  useEffect(() => {
    if (!shouldRender || isVisible) return;

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            setDiagnosticState("visible");
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [shouldRender, isVisible, rootMargin]);

  useEffect(() => {
    if (!isVisible || !shouldRender) return;

    const el = containerRef.current;
    if (!el) return;

    const cleanup = renderAdsterraUnit({
      container: el,
      slotType,
      nonce: context.nonce,
      personalized: context.advertisingConsentGranted,
      onStateChange: (state) => {
        setDiagnosticState(state);
      },
      onLoaded: () => setIsLoaded(true),
      onError: (err) => {
        console.warn(`[ad-slot] failed to load ${slotType}:`, err);
        setHasError(true);
      },
    });

    return () => {
      cleanup();
    };
  }, [isVisible, shouldRender, slotType, context.nonce, context.advertisingConsentGranted]);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      className={`my-8 flex flex-col items-center justify-center ${className}`}
      data-ad-slot={slotType}
      data-ad-state={diagnosticState}
    >
      <div className="flex flex-col items-center">
        {/* Subtle, uppercase sponsor/ad badge */}
        <span className="font-mono text-[9px] uppercase tracking-widest text-[#8C8C94] mb-1.5 select-none">
          {label}
        </span>

        {/* Ad container with reserved width & height */}
        <div
          className="relative overflow-hidden bg-[#FAFAF8] border border-[#EFEFEA] flex items-center justify-center transition-opacity duration-300"
          style={{
            width: `${config.width}px`,
            height: `${config.height}px`,
            maxWidth: "100%",
          }}
        >
          {/* Placeholder shown while loading */}
          {!isLoaded && !hasError && (
            <div className="absolute inset-0">
              <AdPlaceholder width={config.width} height={config.height} />
            </div>
          )}

          {/* Target container where friendly iframe is injected */}
          <div
            ref={containerRef}
            className={`w-full h-full flex items-center justify-center ${
              isLoaded ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>
      </div>
    </div>
  );
}
