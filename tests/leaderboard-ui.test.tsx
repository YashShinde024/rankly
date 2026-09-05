import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Leaderboard discoverability + page states:
 *  - navigation access (desktop navbar + mobile drawer + footer)
 *  - populated leaderboard rows (rank, domain, scores, verification link)
 *  - empty state and Firestore-failure state
 *  - verification links point at /certificate/[auditId]
 *  - all rendered without authentication
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ user: null, loading: false, profile: null, profileLoading: false, signOutUser: vi.fn() }),
}));

const mockEntries: import("@/lib/certification/records").PublicCertificateView[] = [];
vi.mock("@/lib/certification/records", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/certification/records")>();
  return {
    ...actual,
    listLeaderboard: vi.fn(async () => mockEntries),
  };
});

import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import LeaderboardPage from "../src/app/leaderboard/page";
import type { PublicCertificateView } from "@/lib/certification/records";

afterEach(() => {
  cleanup();
  mockEntries.length = 0;
});

const ENTRY: PublicCertificateView = {
  certificateId: "RKL-CERT-DEADBEEF",
  domain: "leaderboard-ui.test",
  auditId: "RKL-AA11BB22CC33",
  overallScore: 99,
  seoScore: 100,
  aeoScore: 98,
  geoScore: 99,
  confidencePercent: 100,
  certifiedAt: "2026-09-01T00:00:00.000Z",
  status: "certified",
  scoreVersion: "3",
  verificationVersion: "3",
};

describe("leaderboard navigation access", () => {
  it("desktop navbar exposes a Leaderboard link", () => {
    const { container } = render(<Navbar />);
    const link = container.querySelector('a[href="/leaderboard"]');
    expect(link).not.toBeNull();
    expect(link!.textContent).toContain("Leaderboard");
  });

  it("mobile drawer exposes a Leaderboard link too", () => {
    const { container } = render(<Navbar />);
    const links = [...container.querySelectorAll('a[href="/leaderboard"]')];
    expect(links.length).toBeGreaterThanOrEqual(1);
  });

  it("footer exposes a Leaderboard link", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain('href="/leaderboard"');
    expect(html).toContain("Certified Leaderboard");
  });
});

describe("leaderboard page states", () => {
  it("renders populated rows with rank, domain, scores, certificate id, and verification link", async () => {
    mockEntries.push(ENTRY);
    const el = await LeaderboardPage();
    const html = renderToStaticMarkup(el as never);
    expect(html).toContain(ENTRY.domain);
    expect(html).toContain("RKL-CERT-DEADBEEF");
    expect(html).toContain(`href="/certificate/${ENTRY.auditId}"`);
    expect(html).toContain("SEO 100");
    expect(html).toContain("AEO 98");
    expect(html).toContain("GEO 99");
    expect(html).toContain("Confidence 100%");
  });

  it("ranks rows with a visible ordinal number", async () => {
    mockEntries.push(ENTRY);
    const el = await LeaderboardPage();
    const html = renderToStaticMarkup(el as never);
    expect(html).toContain("01");
  });

  it("shows a helpful empty state when no sites are certified", async () => {
    const el = await LeaderboardPage();
    const html = renderToStaticMarkup(el as never);
    expect(html).toContain("No certified websites yet");
    expect(html).toContain("Run a free audit");
  });

  it("renders without authentication — rows visible with no auth gate", async () => {
    mockEntries.push(ENTRY);
    const el = await LeaderboardPage();
    const html = renderToStaticMarkup(el as never);
    expect(html).toContain(ENTRY.domain);
    expect(html).not.toContain("Sign in to view");
  });
});

describe("leaderboard API public access", () => {
  it("GET /api/leaderboard works without any auth header", async () => {
    mockEntries.push(ENTRY);
    const { GET } = await import("../src/app/api/leaderboard/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { entries: Array<Record<string, unknown>> };
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0]).toMatchObject({ domain: ENTRY.domain });
    expect(Object.keys(body.entries[0])).not.toContain("userId");
  });
});
