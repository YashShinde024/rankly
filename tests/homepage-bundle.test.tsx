import { describe, it, expect, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Bundle + link + third-party regression guards (static source analysis):
 *  - the homepage route closure contains no framer-motion import
 *  - no Google favicon runtime dependency remains
 *  - no /leaderboard links remain (redirect in next.config is the only
 *    sanctioned reference)
 */

const SRC = path.resolve(__dirname, "../src");

function read(p: string): string {
  return fs.readFileSync(p, "utf8");
}

function resolveImport(fromFile: string, spec: string): string | null {
  if (spec.startsWith("@/")) {
    const base = path.join(SRC, spec.slice(2));
    for (const cand of [`${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
      if (fs.existsSync(cand)) return cand;
    }
    return null;
  }
  if (spec.startsWith("./") || spec.startsWith("../")) {
    const base = path.resolve(path.dirname(fromFile), spec);
    for (const cand of [`${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
      if (fs.existsSync(cand)) return cand;
    }
    return null;
  }
  return null; // bare package — leaf
}

/** Transitive source closure of entry files (follows relative + @/ imports). */
function closure(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...entries];
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file) || !fs.existsSync(file)) continue;
    seen.add(file);
    const src = read(file);
    const specs = new Set<string>();
    for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) specs.add(m[1]);
    for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) specs.add(m[1]);
    for (const spec of specs) {
      const resolved = resolveImport(file, spec);
      if (resolved && !seen.has(resolved)) stack.push(resolved);
    }
  }
  return seen;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

describe("homepage client-bundle regression", () => {
  it("the homepage route closure has zero framer-motion imports", () => {
    const files = closure([path.join(SRC, "app/page.tsx"), path.join(SRC, "app/layout.tsx")]);
    expect(files.size).toBeGreaterThan(10);
    const offenders = [...files].filter((f) => /from\s+["']framer-motion["']/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe("third-party runtime dependencies", () => {
  it("no Google favicon endpoint remains anywhere in src", () => {
    const offenders = walk(SRC).filter((f) => read(f).includes("google.com/s2/favicons"));
    expect(offenders).toEqual([]);
  });
});

describe("leaderboard removal", () => {
  it('no href="/leaderboard" links remain in src', () => {
    const offenders = walk(SRC).filter((f) => read(f).includes('href="/leaderboard"'));
    expect(offenders).toEqual([]);
  });

  it('no "/api/leaderboard" references remain in src', () => {
    const offenders = walk(SRC).filter((f) => read(f).includes("/api/leaderboard"));
    expect(offenders).toEqual([]);
  });

  it('"/leaderboard" appears in src only as the next.config redirect source', () => {
    const offenders = walk(SRC).filter(
      (f) => read(f).includes('"/leaderboard"') && !f.endsWith("next.config.ts")
    );
    expect(offenders).toEqual([]);
    expect(read(path.resolve(__dirname, "../next.config.ts"))).toContain('source: "/leaderboard"');
    expect(read(path.resolve(__dirname, "../next.config.ts"))).toContain('destination: "/verified"');
  });

  it("sitemap lists /verified, not /leaderboard", () => {
    const sitemap = read(path.join(SRC, "app/sitemap.ts"));
    expect(sitemap).toContain("/verified");
    expect(sitemap).not.toContain("/leaderboard");
  });
});

describe("guest homepage mount performs zero network requests", () => {
  it("AuthProvider resolves guest state without fetch", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);
    const { AuthProvider, useAuth } = await import("@/components/auth/auth-provider");
    let seen: { user: unknown; loading: boolean } | null = null;
    function Probe() {
      const { user, loading } = useAuth();
      seen = { user, loading };
      return null;
    }
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(seen).not.toBeNull());
    await waitFor(() => expect((seen as unknown as { loading: boolean }).loading).toBe(false));
    expect((seen as unknown as { user: unknown }).user).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
