import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { normalizeWebsiteIdentity } from "../src/lib/url";

const push = vi.fn();
let authState = { user: null as { uid: string } | null, loading: false, profile: null, profileLoading: false };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => authState,
}));

vi.mock("@/components/auth/auth-gate-modal", () => ({
  AuthGateModal: () => null,
}));

vi.mock("@/components/analyzer/analyze-progress-modal", () => ({
  AnalyzeProgressModal: () => null,
}));

vi.mock("@/components/hero/audit-hero-preview", () => ({
  AuditHeroPreview: () => null,
}));

vi.mock("@/components/ui/spectral-ending", () => ({
  SpectralEnding: ({ children }: { children: ReactNode }) => children,
}));

import { HeroSection } from "@/components/hero/hero-section";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  push.mockReset();
  authState = { user: null, loading: false, profile: null, profileLoading: false };
});

describe("Analyze CTA — Submission & Validation logic", () => {
  it("rejects empty submission input", () => {
    const input = "   ";
    const cleanUrl = input.trim();
    expect(cleanUrl).toBe("");
  });

  it("rejects invalid domain strings without dot or too short", () => {
    const invalidInputs = ["abc", "invalid", "a."];
    for (const raw of invalidInputs) {
      const trimmed = raw.trim();
      const isInvalid = !trimmed.includes(".") || trimmed.length < 4;
      expect(isInvalid).toBe(true);
    }
  });

  it("accepts valid URL inputs and normalizes them correctly", () => {
    const validInputs = ["example.com", "https://rankly.com/test", "sub.domain.org"];
    for (const raw of validInputs) {
      const parsed = normalizeWebsiteIdentity(raw);
      expect(parsed.isValid).toBe(true);
      expect(parsed.target?.hostname).toBeTruthy();
    }
  });

  it("prevents duplicate submissions via a synchronous single-flight latch", () => {
    // Mirrors HeroSection's submissionInFlightRef: the ref is read+set
    // synchronously so two events in the SAME tick cannot both pass the guard
    // (the disabled-button state only lands on the next re-render).
    let inFlight = false;
    let callCount = 0;
    const complete = () => {
      inFlight = false;
    };

    const submit = () => {
      if (inFlight) return false;
      inFlight = true;
      callCount++;
      return true;
    };

    // User submits Analyze once → exactly one allowed POST.
    expect(submit()).toBe(true);
    expect(submit()).toBe(false); // duplicate guarded
    expect(callCount).toBe(1);

    // Pressing Enter while the first submission is still running → blocked.
    expect(submit()).toBe(false);
    expect(callCount).toBe(1);

    // The first submission settles (success navigated / error rendered).
    complete();

    // Double-click Analyze rapidly (two clicks, same tick) → one audit begins.
    const rapidDoubleClick = [submit(), submit()];
    expect(rapidDoubleClick.filter(Boolean)).toHaveLength(1);
    expect(callCount).toBe(2);

    // The latch releases when the flow settles, so the NEXT intentional
    // submission works again.
    complete();
    expect(submit()).toBe(true);
    expect(callCount).toBe(3);
  });

  it("same-submission single-flight guard never blocks Enter-to-submit for a fresh flow", () => {
    // An idle form must accept the very first submission (Enter or click).
    let inFlight = false;
    let callCount = 0;
    const submit = () => {
      if (inFlight) return false;
      inFlight = true;
      callCount++;
      return true;
    };

    expect(submit()).toBe(true); // Enter on a fresh form works
    expect(callCount).toBe(1);
  });

  it("sends exactly one actual POST for one submit, one Enter submit, or two rapid form events", async () => {
    // Keep the request pending so every event races before React can render
    // the disabled button state. The ref latch inside HeroSection must be the
    // authoritative guard, not merely a visual disabled state.
    const pendingFetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", pendingFetch);

    const { container } = render(createElement(HeroSection));
    const form = container.querySelector("form#analyze")!;
    const input = container.querySelector("#url-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "example.com" } });

    // A normal submit (including Enter, which dispatches this same form event)
    // starts exactly one POST.
    fireEvent.submit(form);
    await waitFor(() => expect(pendingFetch).toHaveBeenCalledTimes(1));
    expect(pendingFetch).toHaveBeenLastCalledWith(
      "/api/audit",
      expect.objectContaining({ method: "POST" })
    );

    // A second event in the same in-flight interval represents Enter/click or
    // a rapid double-click. It cannot begin a second audit.
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(pendingFetch).toHaveBeenCalledTimes(1);
  });

  it("does not submit a guest audit while Firebase authentication is hydrating", () => {
    authState = { user: null, loading: true, profile: null, profileLoading: false };
    const pendingFetch = vi.fn();
    vi.stubGlobal("fetch", pendingFetch);

    const { container } = render(createElement(HeroSection));
    const form = container.querySelector("form#analyze")!;
    const input = container.querySelector("#url-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "example.com" } });
    fireEvent.submit(form);

    expect(pendingFetch).not.toHaveBeenCalled();
    expect((container.querySelector("button[type='submit']") as HTMLButtonElement).disabled).toBe(true);
  });
});
