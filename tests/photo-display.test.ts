import { describe, expect, it } from "vitest";
import { getDisplayPhotoUrl, isPrivateRanklyAvatarUrl } from "../src/lib/photo/display-photo";

describe("canonical profile photo display", () => {
  it("never uses the provider image — custom avatar or initials fallback", () => {
    expect(getDisplayPhotoUrl({ profilePhotoURL: null, profilePhotoSource: null, providerPhotoURL: "https://google.test/a.png" })).toBeNull();
    expect(getDisplayPhotoUrl({ profilePhotoURL: "https://google.test/a.png", profilePhotoSource: "provider", providerPhotoURL: "https://google.test/a.png" })).toBeNull();
  });

  it("prefers the Firestore Rankly photo over Firebase provider metadata", () => {
    expect(getDisplayPhotoUrl({ profilePhotoURL: "/api/profile-photo/u?v=one", profilePhotoSource: "custom", providerPhotoURL: "https://google.test/a.png" })).toBe("/api/profile-photo/u?v=one");
  });

  it("keeps an explicit Rankly removal removed after later auth syncs", () => {
    expect(getDisplayPhotoUrl({ profilePhotoURL: null, profilePhotoSource: "removed", providerPhotoURL: "https://google.test/a.png" })).toBeNull();
  });

  it("only classifies the Rankly avatar proxy as private", () => {
    expect(isPrivateRanklyAvatarUrl("/api/profile-photo/user_1?v=abc")).toBe(true);
    expect(isPrivateRanklyAvatarUrl("https://lh3.googleusercontent.com/avatar")).toBe(false);
    expect(isPrivateRanklyAvatarUrl("/api/profile-photo/../other")).toBe(false);
  });
});
