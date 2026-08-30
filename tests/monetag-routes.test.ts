// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

/**
 * Monetag route-exclusion guard (structural).
 *
 * Monetag must stay limited to the content surfaces — the homepage, blog
 * posts, and the resources index — and must NEVER be mounted on product or
 * account surfaces where ad execution would be intrusive or problematic:
 * audit/report pages, my-reports, account, onboarding, auth pages, and API
 * routes.
 */
describe("MonetagAd route exclusion", () => {
  const appDir = path.resolve(__dirname, "../src/app");

  /** Collect every page/route file under src/app. */
  function collectFiles(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collectFiles(full, out);
      else if (/\.tsx$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const FORBIDDEN = [
    /^audit(\/|$)/, // audit list + /audit/[id] reports
    /^my-reports(\/|$)/,
    /^account(\/|$)/,
    /^onboarding(\/|$)/,
    /^login(\/|$)/,
    /^signup(\/|$)/,
    /^auth(\/|$)/,
    /^api(\/|$)/,
  ];

  function routeOf(file: string): string {
    const rel = path.relative(appDir, file).replace(/\\+/g, "/");
    const withoutPage = rel === "page.tsx" ? "" : rel.replace(/\/page\.tsx$/, "");
    return withoutPage === "" ? "/" : `/${withoutPage}/`;
  }

  it("MonetagAd is mounted on exactly the allowed content surfaces", () => {
    const all = collectFiles(appDir).filter((f) => !f.includes("csp-report"));
    const mounters = all.filter((f) => fs.readFileSync(f, "utf-8").includes("<MonetagAd"));
    const routes = mounters.map(routeOf).sort();
    expect(routes).toEqual(["/", "/blog/[slug]/", "/resources/"]);
  });

  it("MonetagAd is never mounted on product/account/auth/api surfaces", () => {
    const all = collectFiles(appDir);
    const offenders = all.filter((f) => {
      const route = routeOf(f);
      return FORBIDDEN.some((re) => re.test(route)) && fs.readFileSync(f, "utf-8").includes("MonetagAd");
    });
    expect(offenders).toEqual([]);
  });
});
