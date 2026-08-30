// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { MonetagAd, resetMonetagInjection } from "@/components/ads/monetag-ad";

const SELECTOR = `script[data-zone="11688447"]`;

function findScript(): HTMLScriptElement | null {
  return document.querySelector(SELECTOR);
}

afterEach(() => {
  cleanup();
  resetMonetagInjection();
  vi.restoreAllMocks();
});

describe("MonetagAd", () => {
  it("renders Advertisement disclosure label", () => {
    render(<MonetagAd />);
    expect(screen.getByText("Advertisement")).toBeDefined();
  });

  it("renders a reserved ad container", () => {
    render(<MonetagAd />);
    const container = document.querySelector(".monetag-ad-container");
    expect(container).toBeDefined();
  });

  it("injects exactly one script with correct src and async loading", () => {
    render(<MonetagAd />);
    const script = findScript();
    expect(script).toBeDefined();
    expect(script?.getAttribute("src")).toBe("https://nap5k.com/tag.min.js");
    expect(script?.async).toBe(true);
  });

  it("injects into document.head, never into a React-managed subtree", () => {
    const { container } = render(<MonetagAd />);
    const script = findScript();
    expect(script).toBeDefined();
    // The React-owned wrapper must stay free of provider-owned elements so
    // React never reconciles over provider DOM mutations.
    expect(container.querySelector(SELECTOR)).toBeNull();
    expect(document.head.querySelector(SELECTOR)).not.toBeNull();
  });

  it("does not inject duplicate scripts on re-render", () => {
    const { rerender } = render(<MonetagAd />);
    rerender(<MonetagAd />);
    rerender(<MonetagAd />);
    expect(document.querySelectorAll(SELECTOR)).toHaveLength(1);
  });

  it("client navigation (unmount + remount) never duplicates the script", () => {
    const first = render(<MonetagAd />);
    const script = findScript()!;
    // Successful load before unmount.
    act(() => {
      script.dispatchEvent(new Event("load"));
    });
    first.unmount();

    const second = render(<MonetagAd />);
    expect(document.querySelectorAll(SELECTOR)).toHaveLength(1);
    expect(second.container.querySelector(SELECTOR)).toBeNull();
    expect(screen.getByText("Advertisement")).toBeDefined();
  });

  it("marks a failed load and REMOVES the dead script element", () => {
    render(<MonetagAd />);
    const script = findScript()!;
    act(() => {
      script.dispatchEvent(new Event("error"));
    });
    expect(findScript()).toBeNull();
    expect(screen.getByText("Advertisement unavailable.")).toBeDefined();
  });

  it("retries after a failed load (failure is never a permanent latch)", () => {
    const first = render(<MonetagAd />);
    act(() => {
      findScript()!.dispatchEvent(new Event("error"));
    });
    first.unmount();

    // Next mount — a fresh script element is created (retry).
    render(<MonetagAd />);
    const retryScript = findScript();
    expect(retryScript).toBeDefined();
    expect(retryScript).not.toBe(null);

    // And the retry can still succeed.
    act(() => {
      retryScript!.dispatchEvent(new Event("load"));
    });
    expect(screen.queryByText("Advertisement unavailable.")).toBeNull();
  });

  it("reuses an in-flight script from a previous mount instead of duplicating", () => {
    const first = render(<MonetagAd />);
    const original = findScript()!;
    first.unmount(); // unmount while still loading

    render(<MonetagAd />);
    const scripts = document.querySelectorAll(SELECTOR);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toBe(original);
  });

  it("container reserves space to prevent CLS", () => {
    render(<MonetagAd />);
    const container = document.querySelector(".monetag-ad-container");
    expect(container?.className).toContain("min-h-[250px]");
  });

  it("container stays within content width without overflow", () => {
    render(<MonetagAd />);
    const container = document.querySelector(".monetag-ad-container");
    expect(container?.className).toContain("w-full");
  });

  it("returns null when explicitly disabled and injects nothing", () => {
    const { container } = render(<MonetagAd disabled />);
    expect(container.innerHTML).toBe("");
    expect(findScript()).toBeNull();
  });

  it("does not inject when disabled, even after toggling", () => {
    const { rerender } = render(<MonetagAd disabled />);
    rerender(<MonetagAd />);
    expect(findScript()).not.toBeNull();
    rerender(<MonetagAd disabled />);
    // The script remains in the document (provider state), but the component
    // renders nothing — no new injection happens on further toggles.
    const count = document.querySelectorAll(SELECTOR).length;
    rerender(<MonetagAd />);
    expect(document.querySelectorAll(SELECTOR).length).toBeLessThanOrEqual(count);
  });
});
