"use client";

import React from "react";
import type { AdSlotType } from "@/lib/ads/ad-config";
import { getResponsiveVisibility } from "@/lib/ads/ad-utils";
import { AdSlot } from "./ad-slot";

export interface BannerAdProps {
  slotType: AdSlotType;
  label?: string;
  className?: string;
  mobileOnly?: boolean;
}

/**
 * Display banner rendering component with responsive visibility wrappers.
 */
export function BannerAd({
  slotType,
  label = "ADVERTISEMENT",
  className = "",
  mobileOnly = false,
}: BannerAdProps) {
  const responsiveClass = getResponsiveVisibility(slotType, mobileOnly);

  return (
    <div className={`w-full justify-center ${responsiveClass} ${className}`}>
      <AdSlot slotType={slotType} label={label} />
    </div>
  );
}

/**
 * Responsive banner pair that automatically displays:
 * - 728x90 desktop leaderboard on >=768px screens
 * - 320x50 mobile banner on <768px screens
 */
export function ResponsiveLeaderboardPair({
  label = "ADVERTISEMENT",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`w-full flex justify-center ${className}`}>
      <BannerAd slotType="desktop-leaderboard" label={label} />
      <BannerAd slotType="mobile-banner" label={label} mobileOnly />
    </div>
  );
}

/**
 * Responsive compact banner pair that automatically displays:
 * - 468x60 compact banner on >=640px screens
 * - 320x50 mobile banner on <640px screens
 */
export function ResponsiveCompactPair({
  label = "ADVERTISEMENT",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`w-full flex justify-center ${className}`}>
      <BannerAd slotType="compact-horizontal" label={label} />
      <div className="flex sm:hidden w-full justify-center">
        <AdSlot slotType="mobile-banner" label={label} />
      </div>
    </div>
  );
}
