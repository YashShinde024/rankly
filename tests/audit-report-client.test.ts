import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/firebase/api")>();
  return { ...actual, authenticatedFetch: vi.fn() };
});

import {
  AuthenticationTokenError,
  authenticatedFetch,
} from "@/lib/firebase/api";
import { loadAuditReport } from "@/app/audit/[id]/audit-report-client";

const AUDIT_ID = "RKL-AB12CD34EF56";
const report = { id: AUDIT_ID, domain: "example.com" };

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuditReportClient report loading", () => {
  const plainFetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", plainFetch);
  });

  it("waits for Firebase hydration without issuing an anonymous GET, then uses an authenticated GET", async () => {
    expect(await loadAuditReport(AUDIT_ID, "deferred")).toEqual({ kind: "deferred" });
    expect(plainFetch).not.toHaveBeenCalled();
    expect(authenticatedFetch).not.toHaveBeenCalled();

    vi.mocked(authenticatedFetch).mockResolvedValue(response(200, { report }));
    await expect(loadAuditReport(AUDIT_ID, "authenticated")).resolves.toMatchObject({ kind: "ready" });
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    expect(plainFetch).not.toHaveBeenCalled();
  });

  it("uses anonymous retrieval only after auth is definitely signed out", async () => {
    plainFetch.mockResolvedValue(response(200, { report }));

    await expect(loadAuditReport(AUDIT_ID, "anonymous")).resolves.toMatchObject({ kind: "ready" });
    expect(plainFetch).toHaveBeenCalledWith(`/api/audit/${AUDIT_ID}`, expect.any(Object));
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  it("does not downgrade a transient token failure to an anonymous GET", async () => {
    vi.mocked(authenticatedFetch).mockRejectedValue(new AuthenticationTokenError());

    await expect(loadAuditReport(AUDIT_ID, "authenticated")).resolves.toEqual({ kind: "session" });
    expect(plainFetch).not.toHaveBeenCalled();
  });

  it.each([
    [401, "session"],
    [404, "notfound"],
    [503, "unavailable"],
  ] as const)("classifies HTTP %i as %s", async (status, kind) => {
    vi.mocked(authenticatedFetch).mockResolvedValue(response(status, {}));
    await expect(loadAuditReport(AUDIT_ID, "authenticated")).resolves.toEqual({ kind });
    expect(plainFetch).not.toHaveBeenCalled();
  });
});
