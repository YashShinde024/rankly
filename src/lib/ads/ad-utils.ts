/**
 * Utility functions for responsive ad breakpoints and styling.
 */

import type { AdSlotType } from "./ad-config";

export interface ResponsiveVisibility {
  /**
   * Tailwind classes to apply for responsive hiding/showing.
   */
  containerClass: string;
}

/**
 * Returns Tailwind responsive visibility classes for an ad unit:
 * - 728x90 (Desktop Leaderboard): visible on md+ (>=768px), hidden on smaller.
 * - 468x60 (Compact Horizontal): visible on sm+ (>=640px), hidden on smaller.
 * - 300x250 (Rectangle): visible across all viewports (fits 320px+ with minimal padding).
 * - 160x600 (Large Vertical): visible only on xl+ (>=1280px) in side rails, hidden elsewhere.
 * - 160x300 (Small Vertical): visible only on lg+ (>=1024px) in side rails, hidden elsewhere.
 * - 320x50 (Mobile Banner): visible only on mobile/tablet (hidden on lg+ or md+ when paired with desktop).
 */
export function getResponsiveVisibility(type: AdSlotType, mobileOnly = false): string {
  switch (type) {
    case "desktop-leaderboard":
      return "hidden md:flex";
    case "compact-horizontal":
      return "hidden sm:flex";
    case "large-vertical":
      return "hidden xl:flex";
    case "small-vertical":
      return "hidden lg:flex";
    case "mobile-banner":
      return mobileOnly ? "flex md:hidden" : "flex";
    case "rectangle":
      return "flex";
    default:
      return "flex";
  }
}

