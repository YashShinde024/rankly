// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { AD_UNITS, type AdSlotType } from "../src/lib/ads/ad-config";
import { isAdPermittedOnRoute } from "../src/lib/ads/ad-routes";
import { renderAdsterraUnit } from "../src/lib/ads/ad-loader";
import { getResponsiveVisibility } from "../src/lib/ads/ad-utils";

describe("Adsterra centralized configuration (AD_UNITS)", () => {
  it("defines all six required publisher ad units with exact keys and dimensions", () => {
    const expectedKeys: Record<AdSlotType, { key: string; width: number; height: number; scriptUrl: string }> = {
      "mobile-banner": {
        key: "51b82f11a81576f70182ab97559c87d7",
        width: 320,
        height: 50,
        scriptUrl: "https://bicea.org/22/51b82f11a81576f70182ab97559c87d7",
      },
      "large-vertical": {
        key: "16dcb35002b38c1f5d8a200f0165ef46",
        width: 160,
        height: 600,
        scriptUrl: "https://bicea.org/22/16dcb35002b38c1f5d8a200f0165ef46",
      },
      "small-vertical": {
        key: "c338df2ed99efc7f70235fcf9bb9ede2",
        width: 160,
        height: 300,
        scriptUrl: "https://bicea.org/22/c338df2ed99efc7f70235fcf9bb9ede2",
      },
      "compact-horizontal": {
        key: "85e9bf61508a26e68ce2fab5e0313dce",
        width: 468,
        height: 60,
        scriptUrl: "https://bicea.org/22/85e9bf61508a26e68ce2fab5e0313dce",
      },
      rectangle: {
        key: "1485664faaee9987cb2ac65fbf0b1caa",
        width: 300,
        height: 250,
        scriptUrl: "https://bicea.org/22/1485664faaee9987cb2ac65fbf0b1caa",
      },
      "desktop-leaderboard": {
        key: "bc7da7d02de5fb5ea7e0689844fb46d0",
        width: 728,
        height: 90,
        scriptUrl: "https://bicea.org/22/bc7da7d02de5fb5ea7e0689844fb46d0",
      },
    };

    for (const [type, expected] of Object.entries(expectedKeys) as [AdSlotType, typeof expectedKeys[AdSlotType]][]) {
      const unit = AD_UNITS[type];
      expect(unit).toBeDefined();
      expect(unit.key).toBe(expected.key);
      expect(unit.width).toBe(expected.width);
      expect(unit.height).toBe(expected.height);
      expect(unit.scriptUrl).toBe(expected.scriptUrl);
      expect(unit.format).toBe("iframe");
    }
  });
});

describe("Route permit checks (isAdPermittedOnRoute)", () => {
  it("allows advertising on public content routes", () => {
    expect(isAdPermittedOnRoute("/")).toBe(true);
    expect(isAdPermittedOnRoute("/website-analyzer")).toBe(true);
    expect(isAdPermittedOnRoute("/seo-analyzer")).toBe(true);
    expect(isAdPermittedOnRoute("/blog")).toBe(true);
    expect(isAdPermittedOnRoute("/blog/technical-seo-audit-guide")).toBe(true);
    expect(isAdPermittedOnRoute("/resources")).toBe(true);
    expect(isAdPermittedOnRoute("/resources/technical-seo/canonical-tags")).toBe(true);
    expect(isAdPermittedOnRoute("/audit/RKL-1234567890AB")).toBe(true);
    expect(isAdPermittedOnRoute("/about")).toBe(true);
    expect(isAdPermittedOnRoute("/how-it-works")).toBe(true);
    expect(isAdPermittedOnRoute("/legal")).toBe(true);
  });

  it("strictly excludes sensitive and authentication routes", () => {
    expect(isAdPermittedOnRoute("/login")).toBe(false);
    expect(isAdPermittedOnRoute("/signup")).toBe(false);
    expect(isAdPermittedOnRoute("/forgot-password")).toBe(false);
    expect(isAdPermittedOnRoute("/onboarding")).toBe(false);
    expect(isAdPermittedOnRoute("/account")).toBe(false);
    expect(isAdPermittedOnRoute("/account/deletion-pending")).toBe(false);
    expect(isAdPermittedOnRoute("/account/reactivate")).toBe(false);
    expect(isAdPermittedOnRoute("/certificate")).toBe(false);
    expect(isAdPermittedOnRoute("/certificate/RKL-123")).toBe(false);
    expect(isAdPermittedOnRoute("/certificate/RKL-123/print")).toBe(false);
    expect(isAdPermittedOnRoute("/verified")).toBe(false);
    expect(isAdPermittedOnRoute("/my-reports")).toBe(false);
    expect(isAdPermittedOnRoute("/api/audit")).toBe(false);
    expect(isAdPermittedOnRoute(null)).toBe(false);
    expect(isAdPermittedOnRoute("")).toBe(false);
  });
});

describe("Responsive visibility mapping (getResponsiveVisibility)", () => {
  it("maps desktop leaderboard and vertical side rails appropriately", () => {
    expect(getResponsiveVisibility("desktop-leaderboard")).toContain("hidden md:flex");
    expect(getResponsiveVisibility("large-vertical")).toContain("hidden xl:flex");
    expect(getResponsiveVisibility("small-vertical")).toContain("hidden lg:flex");
    expect(getResponsiveVisibility("compact-horizontal")).toContain("hidden sm:flex");
    expect(getResponsiveVisibility("rectangle")).toBe("flex");
    expect(getResponsiveVisibility("mobile-banner", true)).toBe("flex md:hidden");
  });
});

describe("Ad loader execution and isolation (renderAdsterraUnit)", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it("creates an isolated friendly iframe with exact dimensions and sandboxed configuration", () => {
    const cleanup = renderAdsterraUnit({
      container,
      slotType: "desktop-leaderboard",
      nonce: "test-nonce-123",
    });

    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("width")).toBe("728");
    expect(iframe?.getAttribute("height")).toBe("90");

    // Clean up
    cleanup();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("handles concurrent rendering of multiple ad units without conflict", () => {
    const container1 = document.createElement("div");
    const container2 = document.createElement("div");
    document.body.appendChild(container1);
    document.body.appendChild(container2);

    const cleanup1 = renderAdsterraUnit({
      container: container1,
      slotType: "desktop-leaderboard",
    });
    const cleanup2 = renderAdsterraUnit({
      container: container2,
      slotType: "mobile-banner",
    });

    const iframe1 = container1.querySelector("iframe");
    const iframe2 = container2.querySelector("iframe");

    expect(iframe1?.getAttribute("width")).toBe("728");
    expect(iframe2?.getAttribute("width")).toBe("320");

    cleanup1();
    cleanup2();

    container1.remove();
    container2.remove();
  });

  it("reports honest lifecycle states: mounted -> script_requested -> script_loaded -> render_state_unknown", () => {
    const states: string[] = [];
    let loadedCalled = false;

    const cleanup = renderAdsterraUnit({
      container,
      slotType: "rectangle",
      onStateChange: (state) => states.push(state),
      onLoaded: () => {
        loadedCalled = true;
      },
    });

    expect(states).toContain("mounted");
    expect(states).toContain("script_requested");

    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();

    // Trigger the pre-bound bridge load callback to verify callback flow
    const win = iframe?.contentWindow as unknown as { __rklAdLoaded?: () => void };
    expect(typeof win?.__rklAdLoaded).toBe("function");
    win.__rklAdLoaded?.();

    expect(states).toContain("script_loaded");
    expect(states).toContain("render_state_unknown");
    // Ensure we do NOT falsely assert creative_rendered
    expect(states).not.toContain("creative_rendered");
    expect(loadedCalled).toBe(true);

    cleanup();
  });

  it("enforces terminal-state guard: once error or timeout occurs, late success is ignored", () => {
    const states: string[] = [];
    let loadedCalled = false;
    let errorCalled = false;

    const cleanup = renderAdsterraUnit({
      container,
      slotType: "rectangle",
      onStateChange: (state) => states.push(state),
      onLoaded: () => {
        loadedCalled = true;
      },
      onError: () => {
        errorCalled = true;
      },
    });

    const iframe = container.querySelector("iframe");
    const win = iframe?.contentWindow as unknown as {
      __rklAdLoaded?: () => void;
      __rklAdError?: (e: unknown) => void;
    };

    // Trigger error first
    win?.__rklAdError?.(new Error("Network failed"));

    expect(states).toContain("error");
    expect(errorCalled).toBe(true);

    // Late success event must NOT overwrite terminal error state
    win?.__rklAdLoaded?.();
    expect(states).not.toContain("script_loaded");
    expect(loadedCalled).toBe(false);

    cleanup();
  });

  it("cleans up timeout and removes iframe on unmount", () => {
    const cleanup = renderAdsterraUnit({
      container,
      slotType: "rectangle",
    });

    expect(container.querySelector("iframe")).not.toBeNull();
    cleanup();
    expect(container.querySelector("iframe")).toBeNull();
  });
});

describe("Cookie Consent and Preferences", () => {
  it("persists consent preferences to document.cookie and localStorage", async () => {
    const { persistConsent, readStoredConsent } = await import("../src/components/cookie-consent/cookie-provider");
    const { CONSENT_COOKIE_NAME, CONSENT_STORAGE_KEY, CURRENT_CONSENT_VERSION } = await import("../src/components/cookie-consent/cookie-consent-config");

    const state = {
      essential: true as const,
      preferences: true,
      analytics: false,
      advertising: true,
      timestamp: new Date().toISOString(),
      version: CURRENT_CONSENT_VERSION,
    };

    persistConsent(state);

    const stored = readStoredConsent();
    expect(stored).not.toBeNull();
    expect(stored?.preferences).toBe(true);
    expect(stored?.analytics).toBe(false);
    expect(stored?.advertising).toBe(true);
    expect(document.cookie).toContain(CONSENT_COOKIE_NAME);
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"advertising":true');
  });
});
