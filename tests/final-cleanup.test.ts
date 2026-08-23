import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "..");

/**
 * Final-cleanup regression tests (Phase 3 Step 5 follow-up):
 * static guarantees that keep removed/dead things from creeping back.
 */

describe("final cleanup regressions", () => {
  it("legacy audit import endpoint is fully removed", () => {
    expect(existsSync(join(ROOT, "src/app/api/audit/import"))).toBe(false);
    // No source file may still call it.
    const notFound = readFileSync(join(ROOT, "src/components/audit/audit-not-found.tsx"), "utf8");
    expect(notFound).not.toContain("audit/import");
    expect(notFound).not.toContain("getCachedAuditReport");
  });

  it("blog remains reachable through internal navigation", () => {
    const footer = readFileSync(join(ROOT, "src/components/footer/footer.tsx"), "utf8");
    expect(footer).toContain('"/blog"');
    const resources = readFileSync(join(ROOT, "src/app/resources/page.tsx"), "utf8");
    expect(resources).toContain('href="/blog"');
  });

  it("no public explore route or API exists", () => {
    expect(existsSync(join(ROOT, "src/app/explore"))).toBe(false);
    expect(existsSync(join(ROOT, "src/app/api/explore"))).toBe(false);
  });
});
