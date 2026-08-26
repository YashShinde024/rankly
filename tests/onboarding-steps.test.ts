import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * ONBOARDING 6-STEP MODEL persistence:
 *
 *   O1  completion writes onboardingCompleted=true + onboardingStep=6
 *   O2  draft step values are clamped to the canonical 1..6 range (server)
 *   O3  out-of-order drafts can never regress a completed profile
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => fakeDb,
}));

import { fakeDb } from "./helpers/fake-firestore";
import {
  ensureUserProfile,
  markOnboardingComplete,
} from "@/lib/firebase/firestore-repo";

beforeEach(() => {
  fakeDb._store.clear();
  fakeDb._failAllSets(false);
  fakeDb._failNextSets(0);
});

describe("onboarding 6-step persistence", () => {
  it("O1: markOnboardingComplete persists completed=true and step=6", async () => {
    await ensureUserProfile(
      { uid: "u1", displayName: null, email: "e@x.com", photoURL: null, provider: "password" },
      { nickname: "U", onboardingStep: 5 }
    );
    await markOnboardingComplete("u1");

    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.onboardingCompleted).toBe(true);
    expect(d.onboardingStep).toBe(6); // Review is the FINAL step of six
  });

  it("O2: draft steps above 6 are clamped server-side", async () => {
    await ensureUserProfile(
      { uid: "u2", displayName: null, email: null, photoURL: null, provider: "password" },
      { onboardingStep: 99 }
    );
    expect(fakeDb._store.get("users/u2")!.data!.onboardingStep).toBe(6);

    await ensureUserProfile(
      { uid: "u3", displayName: null, email: null, photoURL: null, provider: "password" },
      { onboardingStep: -4 }
    );
    expect(fakeDb._store.get("users/u3")!.data!.onboardingStep).toBe(1);
  });

  it("O3: late drafts never regress a completed profile's lifecycle state", async () => {
    await ensureUserProfile(
      { uid: "u4", displayName: null, email: null, photoURL: null, provider: "password" }
    );
    await markOnboardingComplete("u4");

    // A stale wizard request tries to save an old draft state afterwards.
    await ensureUserProfile(
      { uid: "u4", displayName: null, email: null, photoURL: null, provider: "password" },
      { nickname: "Late", onboardingStep: 2 }
    );

    const d = fakeDb._store.get("users/u4")!.data!;
    expect(d.onboardingCompleted).toBe(true);
    expect(d.onboardingStep).toBe(6);
    // Post-onboarding PROFILE fields still update.
    expect(d.nickname).toBe("Late");
  });
});
