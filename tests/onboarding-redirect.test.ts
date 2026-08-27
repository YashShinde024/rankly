import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => fakeDb,
}));

import { fakeDb } from "./helpers/fake-firestore";
import {
  ensureUserProfile,
  getUserProfileSubset,
  markOnboardingComplete,
} from "@/lib/firebase/firestore-repo";

beforeEach(() => {
  fakeDb._store.clear();
  fakeDb._failAllSets(false);
  fakeDb._failNextSets(0);
});

describe("onboarding website persistence and redirect support", () => {
  it("persists onboarding.website during draft saves and reads it back via getUserProfileSubset", async () => {
    await ensureUserProfile(
      { uid: "u_onb1", displayName: "Alex", email: "alex@example.com", photoURL: null, provider: "password" },
      {
        onboarding: {
          websiteType: "saas",
          goals: "seo",
          website: "https://rankly.app",
        },
        onboardingStep: 3,
      }
    );

    const profile = await getUserProfileSubset("u_onb1");
    expect(profile).toBeDefined();
    expect(profile?.onboarding.website).toBe("https://rankly.app");
    expect(profile?.onboarding.websiteType).toBe("saas");
    expect(profile?.onboarding.goals).toBe("seo");
    expect(profile?.onboardingStep).toBe(3);
    expect(profile?.onboardingCompleted).toBe(false);
  });

  it("preserves onboarding website when markOnboardingComplete is called", async () => {
    await ensureUserProfile(
      { uid: "u_onb2", displayName: "Sam", email: "sam@example.com", photoURL: null, provider: "password" },
      {
        onboarding: {
          websiteType: "ecommerce",
          goals: "aeo",
          website: "https://myshop.com",
        },
        onboardingStep: 6,
      }
    );

    await markOnboardingComplete("u_onb2");

    const profile = await getUserProfileSubset("u_onb2");
    expect(profile).toBeDefined();
    expect(profile?.onboardingCompleted).toBe(true);
    expect(profile?.onboardingStep).toBe(6);
    expect(profile?.onboarding.website).toBe("https://myshop.com");
  });
});
