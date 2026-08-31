// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { isMonetagAllowedPath } from "@/lib/monetag/routes";

describe("Monetag route exclusion", () => {
  it("permits exactly the public content routes", () => {
    expect(isMonetagAllowedPath("/")).toBe(true);
    expect(isMonetagAllowedPath("/blog/a-real-post")).toBe(true);
    expect(isMonetagAllowedPath("/resources")).toBe(true);
    expect(isMonetagAllowedPath("/blog")).toBe(false);
  });

  it("never permits product, account, auth, or API routes", () => {
    for (const pathname of [
      "/audit/example",
      "/my-reports",
      "/account",
      "/onboarding",
      "/login",
      "/signup",
      "/auth/callback",
      "/api/audit/example",
    ]) {
      expect(isMonetagAllowedPath(pathname)).toBe(false);
    }
  });

  it("keeps the single document-level loader in RootLayout, not page markup", () => {
    const root = path.resolve(__dirname, "../src/app/layout.tsx");
    const appDir = path.resolve(__dirname, "../src/app");
    const rootSource = fs.readFileSync(root, "utf-8");

    expect(rootSource).toContain("strategy=\"beforeInteractive\"");
    expect(rootSource).toContain("isMonetagAllowedPath");
    expect(rootSource).toContain("<MonetagRouteBoundary />");

    const pageFiles = [
      path.join(appDir, "page.tsx"),
      path.join(appDir, "blog", "[slug]", "page.tsx"),
      path.join(appDir, "resources", "page.tsx"),
    ];
    for (const page of pageFiles) {
      expect(fs.readFileSync(page, "utf-8")).not.toContain("<MonetagScript");
    }
  });

  it("uses a document navigation when a client transition crosses the ad boundary", () => {
    const boundary = path.resolve(
      __dirname,
      "../src/components/ads/monetag-route-boundary.tsx"
    );
    const source = fs.readFileSync(boundary, "utf-8");

    expect(source).toContain("window.location.reload()");
    expect(source).toContain("isMonetagAllowedPath(previous) !== isMonetagAllowedPath(pathname)");
    expect(source).not.toContain("createElement");
    expect(source).not.toContain("appendChild");
  });
});
