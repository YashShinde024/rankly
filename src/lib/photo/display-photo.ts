export type ProfilePhotoSource = "custom" | "provider" | "removed" | null;

export interface DisplayPhotoInput {
  profilePhotoURL: string | null | undefined;
  profilePhotoSource: ProfilePhotoSource | undefined;
  providerPhotoURL: string | null | undefined;
}

/**
 * The single authenticated-UI photo precedence rule.
 *
 * Rankly custom avatar first; otherwise NOTHING (callers render the
 * deterministic initials fallback). Provider (Google) avatars are NEVER used
 * as authenticated-UI fallbacks: they leak random Gmail-style default images
 * into the product and can resurrect imagery the user never chose on Rankly.
 * A confirmed removal is likewise terminal.
 */
export function getDisplayPhotoUrl({ profilePhotoURL, profilePhotoSource }: DisplayPhotoInput): string | null {
  // A confirmed removal is terminal; a legacy provider-sourced URL is not a
  // Rankly custom avatar and must never render (initials instead).
  if (profilePhotoSource === "removed" || profilePhotoSource === "provider") return null;
  if (profilePhotoURL) return profilePhotoURL;
  return null;
}

/** Only Rankly's authenticated proxy ever receives a bearer token. */
export function isPrivateRanklyAvatarUrl(src: string): boolean {
  return /^\/api\/profile-photo\/[A-Za-z0-9_-]+(?:\?[A-Za-z0-9&=._~-]*)?$/.test(src);
}

/**
 * Deterministic initials for the avatar fallback. Same input → same output,
 * no network, no external imagery. Falls back to "?" when nothing usable.
 */
export function initialsFor(displayName: string | null | undefined, email: string | null | undefined): string {
  const source = (displayName || email || "?").trim();
  if (!source || source === "?") return "?";
  // Email without a display name: use the part before "@".
  const base = source.includes("@") && !source.includes(" ") ? source.split("@")[0].replace(/[._-]+/g, " ") : source;
  const initials = base
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return initials || "?";
}
