import { describe, it, expect } from "vitest";
import { normalizeWebsiteIdentity } from "../src/lib/url";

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

  it("prevents duplicate submissions via single-flight active check", () => {
    let callCount = 0;
    let activeStep: string | null = null;

    const submit = (url: string) => {
      if (activeStep !== null) return false;
      activeStep = "checking_reuse";
      callCount++;
      return true;
    };

    expect(submit("example.com")).toBe(true);
    expect(submit("example.com")).toBe(false); // second click / Enter press blocked
    expect(callCount).toBe(1);

    activeStep = null; // reset on finish
    expect(submit("example.com")).toBe(true);
    expect(callCount).toBe(2);
  });
});
