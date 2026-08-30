import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MonetagAd, resetMonetagInjection } from "@/components/ads/monetag-ad";

afterEach(() => {
  cleanup();
  document.querySelectorAll(`script[data-zone="11688447"]`).forEach((s) => s.remove());
  resetMonetagInjection();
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

  it("does not inject duplicate scripts on re-render", () => {
    const { rerender } = render(<MonetagAd />);
    rerender(<MonetagAd />);
    rerender(<MonetagAd />);

    const scripts = document.querySelectorAll(`script[data-zone="11688447"]`);
    expect(scripts.length).toBe(1);
  });

  it("injects script with correct zone and async loading", () => {
    render(<MonetagAd />);
    const script = document.querySelector(`script[data-zone="11688447"]`) as HTMLScriptElement | null;
    expect(script).toBeDefined();
    expect(script?.getAttribute("src")).toBe("https://nap5k.com/tag.min.js");
    expect(script?.async).toBe(true);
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

  it("returns null when explicitly disabled", () => {
    const { container } = render(<MonetagAd disabled />);
    expect(container.innerHTML).toBe("");
  });
});
