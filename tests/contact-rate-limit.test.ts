import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const production = vi.hoisted(() => ({ enabled: true }));
const limiter = vi.hoisted(() => ({ consumeRateLimit: vi.fn() }));

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: vi.fn(() => null),
  isProductionDeployment: () => production.enabled,
}));
vi.mock("@/lib/firebase/firestore-repo", () => ({
  consumeRateLimit: limiter.consumeRateLimit,
  rateLimitKey: (scope: string, value: string) => `${scope}:${value}`,
}));

import { POST } from "../src/app/api/contact/route";

describe("contact distributed limiter", () => {
  it("fails closed in production when the authoritative limiter is unavailable", async () => {
    limiter.consumeRateLimit.mockResolvedValue(null);
    const response = await POST(
      new NextRequest("http://localhost:3000/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Ada", email: "ada@example.com", message: "Please help with my Rankly report." }),
      })
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: "RATE_LIMITER_UNAVAILABLE" });
  });
});
