// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Ad-Free Verification & Regression Suite", () => {
  const rootDir = path.resolve(__dirname, "..");
  const srcDir = path.join(rootDir, "src");
  const layoutPath = path.join(srcDir, "app", "layout.tsx");
  const homePagePath = path.join(srcDir, "app", "page.tsx");
  const blogPagePath = path.join(srcDir, "app", "blog", "[slug]", "page.tsx");
  const resourcesPagePath = path.join(srcDir, "app", "resources", "page.tsx");

  const FORBIDDEN_TOKENS = [
    "11697149", // Monetag Vignette zone ID
    "11688447", // Monetag IPP zone ID
    "n6wxm.com", // Monetag Vignette script host
    "nap5k.com", // Monetag IPP script host
    "ldrws.com", // Monetag Vignette telemetry endpoint
    "rtmark.net", // Monetag sync runtime endpoint
    "aichouphaugn.com", // Monetag Vignette creative host
    "Monetag",
    "monetag",
    "MonetagRouteBoundary",
    "monetag-route-boundary",
    "monetag-ad",
  ];

  it("ensures src directory contains zero forbidden ad identifiers or hosts", () => {
    function scanDirectory(dir: string): string[] {
      const files = fs.readdirSync(dir);
      let matchedFiles: string[] = [];
      for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          matchedFiles = matchedFiles.concat(scanDirectory(fullPath));
        } else if (file.endsWith(".ts") || file.endsWith(".tsx") || file.endsWith(".json")) {
          const content = fs.readFileSync(fullPath, "utf-8");
          for (const token of FORBIDDEN_TOKENS) {
            if (content.includes(token)) {
              matchedFiles.push(`${fullPath} contains token: ${token}`);
            }
          }
        }
      }
      return matchedFiles;
    }

    const violations = scanDirectory(srcDir);
    expect(violations).toEqual([]);
  });

  it("verifies RootLayout has no ad scripts, other monetag metadata, or forced reload boundary", () => {
    const layoutContent = fs.readFileSync(layoutPath, "utf-8");
    expect(layoutContent).not.toContain("Script");
    expect(layoutContent).not.toContain("monetag");
    expect(layoutContent).not.toContain("MonetagRouteBoundary");
    expect(layoutContent).not.toContain("data-zone");
  });

  it("verifies Homepage contains no ad component or placeholder", () => {
    const homeContent = fs.readFileSync(homePagePath, "utf-8");
    expect(homeContent).not.toContain("MonetagAd");
    expect(homeContent).not.toContain("monetag");
    expect(homeContent).not.toContain("Advertisement");
    expect(homeContent).not.toContain("250px");
  });

  it("verifies Blog Post page contains no ad component or placeholder", () => {
    const blogContent = fs.readFileSync(blogPagePath, "utf-8");
    expect(blogContent).not.toContain("MonetagAd");
    expect(blogContent).not.toContain("monetag");
    expect(blogContent).not.toContain("Advertisement");
  });

  it("verifies Resources page contains no ad component or placeholder", () => {
    const resContent = fs.readFileSync(resourcesPagePath, "utf-8");
    expect(resContent).not.toContain("MonetagAd");
    expect(resContent).not.toContain("monetag");
    expect(resContent).not.toContain("Advertisement");
  });

  it("verifies ads and monetag directories are completely deleted from src", () => {
    expect(fs.existsSync(path.join(srcDir, "components", "ads"))).toBe(false);
    expect(fs.existsSync(path.join(srcDir, "lib", "monetag"))).toBe(false);
  });
});
