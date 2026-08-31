// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { MonetagAd } from "@/components/ads/monetag-ad";

afterEach(cleanup);

const componentPath = path.resolve(__dirname, "../src/components/ads/monetag-ad.tsx");
const source = fs.readFileSync(componentPath, "utf-8");
const layoutPath = path.resolve(__dirname, "../src/app/layout.tsx");
const layoutSource = fs.readFileSync(layoutPath, "utf-8");

describe("Monetag integration", () => {
  it("renders the disclosure without a provider-owned slot", () => {
    const { container } = render(<MonetagAd />);

    expect(screen.getByText("Advertisement")).toBeDefined();
    expect(container.querySelector(".monetag-ad-container")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
  });

  it("uses Next's head-capable Script integration with the exact channel configuration", () => {
    expect(layoutSource).toContain('import Script from "next/script"');
    expect(layoutSource).toContain('id={MONETAG_SCRIPT_ID}');
    expect(layoutSource).toContain('src={MONETAG_SCRIPT_SRC}');
    expect(layoutSource).toContain('strategy="beforeInteractive"');
    expect(layoutSource).toContain('data-zone={MONETAG_ZONE}');
    expect(source).toContain('const MONETAG_SCRIPT_SRC = "https://n6wxm.com/vignette.min.js"');
    expect(source).toContain('const MONETAG_ZONE = "11697149"');
    expect(source).not.toContain("nap5k.com");
    expect(source).not.toContain("11688447");
    expect(layoutSource).not.toContain("nap5k.com");
    expect(layoutSource).not.toContain("11688447");
  });

  it("keeps the script outside React-owned ad markup and has no imperative injection model", () => {
    expect(source).not.toContain('"use client"');
    expect(source).not.toContain("useEffect");
    expect(source).not.toContain("createElement");
    expect(source).not.toContain("appendChild");
    expect(source).not.toContain("globalInjected");
    expect(source).not.toContain("monetag-ad-container");
  });

  it("uses one stable Script id so Next can deduplicate it across document navigation", () => {
    expect(source).toContain('MONETAG_SCRIPT_ID = "monetag-ad-channel"');
    expect((layoutSource.match(/<Script/g) ?? [])).toHaveLength(1);
  });

  it("does not reserve an empty fixed-height ad area when the provider fails or renders out of flow", () => {
    expect(source).not.toContain("min-h-[250px]");
  });
});
