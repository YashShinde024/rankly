/**
 * Configuration and types for cookie consent & privacy preference management.
 */

export type CookieCategory = "essential" | "preferences" | "analytics" | "advertising";

export interface CookieConsentPreferences {
  essential: true; // Always true & locked
  preferences: boolean;
  analytics: boolean;
  advertising: boolean;
  version: number;
  timestamp: string; // ISO string
}

export const CONSENT_COOKIE_NAME = "rankly_cookie_consent";
export const CONSENT_STORAGE_KEY = "pref";
export const CURRENT_CONSENT_VERSION = 1;
export const CONSENT_RETENTION_DAYS = 365;

export interface CategoryDetails {
  id: CookieCategory;
  name: string;
  description: string;
  required: boolean;
  examples: string[];
}

export const COOKIE_CATEGORIES: CategoryDetails[] = [
  {
    id: "essential",
    name: "Essential & Security",
    description:
      "Necessary for authentication, account security, rate limiting, and core platform operations. These cannot be disabled.",
    required: true,
    examples: ["Firebase Authentication token", "Rate limit state", "Anti-abuse verification"],
  },
  {
    id: "preferences",
    name: "Preferences & Interface",
    description:
      "Remembers your interface settings, chosen display preferences, and onboarding selections across sessions.",
    required: false,
    examples: ["Dark/light display mode", "Expanded report sections", "Saved filter settings"],
  },
  {
    id: "analytics",
    name: "Analytics & Performance",
    description:
      "Helps us measure site reliability, monitor diagnostic performance, and improve audit responsiveness.",
    required: false,
    examples: ["Performance telemetry", "Error monitoring"],
  },
  {
    id: "advertising",
    name: "Advertising Personalization & Measurement",
    description:
      "Allows our advertising partner (Adsterra) and its delivery network (bicea.org) to measure ad impressions and personalize advertising.",
    required: false,
    examples: ["Adsterra delivery tags", "Impression counters", "Ad personalization cookies"],
  },
];

export const DEFAULT_CONSENT: CookieConsentPreferences = {
  essential: true,
  preferences: false,
  analytics: false,
  advertising: false,
  version: CURRENT_CONSENT_VERSION,
  timestamp: "",
};

