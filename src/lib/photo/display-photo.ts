export type ProfilePhotoSource = "custom" | "provider" | "removed" | null;

export interface DisplayPhotoInput {
  profilePhotoURL: string | null | undefined;
  profilePhotoSource: ProfilePhotoSource | undefined;
  providerPhotoURL: string | null | undefined;
}

/** The single authenticated-UI photo precedence rule. */
export function getDisplayPhotoUrl({ profilePhotoURL, profilePhotoSource, providerPhotoURL }: DisplayPhotoInput): string | null {
  // A confirmed removal is intentional; never resurrect a Google avatar.
  if (profilePhotoSource === "removed") return null;
  // A custom Rankly photo and a first-creation provider fallback are both
  // stored in the profile, so the profile wins over live Auth metadata.
  if (profilePhotoURL) return profilePhotoURL;
  return providerPhotoURL ?? null;
}

/** Only Rankly's authenticated proxy ever receives a bearer token. */
export function isPrivateRanklyAvatarUrl(src: string): boolean {
  return /^\/api\/profile-photo\/[A-Za-z0-9_-]+(?:\?[A-Za-z0-9&=._~-]*)?$/.test(src);
}
