/**
 * Centralized Adsterra publisher and slot configuration.
 *
 * EXACT ADSTERRA CONFIGURATIONS:
 * Six publisher units provided with exact keys, dimensions, scripts and formats.
 */

export interface AdUnitConfig {
  key: string;
  format: "iframe";
  width: number;
  height: number;
  scriptUrl: string;
  params: Record<string, string>;
  name: string;
}

export type AdSlotType =
  | "mobile-banner"
  | "large-vertical"
  | "small-vertical"
  | "compact-horizontal"
  | "rectangle"
  | "desktop-leaderboard";

export const AD_UNITS: Record<AdSlotType, AdUnitConfig> = {
  "mobile-banner": {
    name: "Mobile Banner",
    key: "51b82f11a81576f70182ab97559c87d7",
    format: "iframe",
    width: 320,
    height: 50,
    scriptUrl: "https://bicea.org/22/51b82f11a81576f70182ab97559c87d7",
    params: {},
  },
  "large-vertical": {
    name: "Large Vertical Banner",
    key: "16dcb35002b38c1f5d8a200f0165ef46",
    format: "iframe",
    width: 160,
    height: 600,
    scriptUrl: "https://bicea.org/22/16dcb35002b38c1f5d8a200f0165ef46",
    params: {},
  },
  "small-vertical": {
    name: "Small Vertical Banner",
    key: "c338df2ed99efc7f70235fcf9bb9ede2",
    format: "iframe",
    width: 160,
    height: 300,
    scriptUrl: "https://bicea.org/22/c338df2ed99efc7f70235fcf9bb9ede2",
    params: {},
  },
  "compact-horizontal": {
    name: "Compact Horizontal Banner",
    key: "85e9bf61508a26e68ce2fab5e0313dce",
    format: "iframe",
    width: 468,
    height: 60,
    scriptUrl: "https://bicea.org/22/85e9bf61508a26e68ce2fab5e0313dce",
    params: {},
  },
  rectangle: {
    name: "Rectangle Banner",
    key: "1485664faaee9987cb2ac65fbf0b1caa",
    format: "iframe",
    width: 300,
    height: 250,
    scriptUrl: "https://bicea.org/22/1485664faaee9987cb2ac65fbf0b1caa",
    params: {},
  },
  "desktop-leaderboard": {
    name: "Desktop Leaderboard Banner",
    key: "bc7da7d02de5fb5ea7e0689844fb46d0",
    format: "iframe",
    width: 728,
    height: 90,
    scriptUrl: "https://bicea.org/22/bc7da7d02de5fb5ea7e0689844fb46d0",
    params: {},
  },
} as const;

/**
 * Adsterra host origins required by CSP connect-src, frame-src, and img-src.
 * Includes the script endpoint (bicea.org), asset CDNs (static.nresystems.com, cdn.storageimagedisplay.com),
 * and tracking/partner domain (mamshirt.com).
 */
export const ADSTERRA_ORIGINS = [
  "https://bicea.org",
  "https://static.nresystems.com",
  "https://cdn.storageimagedisplay.com",
  "https://mamshirt.com",
] as const;

