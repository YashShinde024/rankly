export const UX_PREFERENCES_COOKIE = "rankly_preferences";
export const UX_PREFERENCES_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export type ResourceViewPreference = "all" | "seo" | "aeo" | "geo";
export interface UxPreferences { resourceView?: ResourceViewPreference }

export function uxPreferencesCookieOptions(secure = process.env.NODE_ENV === "production") {
  return { path: "/", maxAge: UX_PREFERENCES_MAX_AGE_SECONDS, sameSite: "lax" as const, secure, httpOnly: false };
}

export function parseUxPreferences(value: string | undefined): UxPreferences {
  if (!value || value.length > 128) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Record<string, unknown>;
    return parsed.resourceView === "all" || parsed.resourceView === "seo" || parsed.resourceView === "aeo" || parsed.resourceView === "geo"
      ? { resourceView: parsed.resourceView }
      : {};
  } catch { return {}; }
}

/** Client-readable by design: only a public resource-library filter is stored. */
export function serializeUxPreferences(preferences: UxPreferences, secure = process.env.NODE_ENV === "production"): string {
  return `${UX_PREFERENCES_COOKIE}=${encodeURIComponent(JSON.stringify(preferences))}; Path=/; Max-Age=${UX_PREFERENCES_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
