import { describe, it, expect, beforeEach } from "vitest";
import { POST } from "../src/app/api/audit/route";
import { NextRequest } from "next/server";
import { antiAbuse } from "../src/lib/security/rate-limiter";

const JSON_HEADERS = { "content-type": "application/json" };

beforeEach(() => {
  // The in-process IP pre-filter persists across cases in one worker.
  antiAbuse.reset();
});

function auditReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/audit", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

describe("POST /api/audit Integration Test", () => {
  it("rejects invalid request body with 400", async () => {
    const res = await POST(auditReq({}));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("MISSING_URL");
    expect(data.message).toBeDefined();
  });

  it("rejects non-JSON content type with 415 (Phase 2 Step 5 §10)", async () => {
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ url: "https://example.com" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(415);
    const data = await res.json();
    expect(data.error).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("rejects oversized request bodies with 413 (§2)", async () => {
    const res = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ url: "https://example.com", junk: "x".repeat(20_000) }),
      })
    );
    expect(res.status).toBe(413);
  });

  it("rejects unsupported goal values (§1)", async () => {
    const res = await POST(auditReq({ url: "https://example.com", goals: "rank-first-hacker" }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("INVALID_GOALS");
  });

  it("rejects malformed websiteType values (§1)", async () => {
    const res = await POST(auditReq({ url: "https://example.com", websiteType: { nested: true } }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("INVALID_WEBSITE_TYPE");
  });

  it("rejects SSRF targets with 400 and a stable code (§14 regression)", async () => {
    const res = await POST(auditReq({ url: "http://127.0.0.1:8080" }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("INVALID_URL");
    expect(data.message).toBeDefined();
    // No internal detail leakage in the message.
    expect(data.message).not.toMatch(/firestore|firebase|stack|\/src\//i);
  });

  it("accepts an array body shape only as invalid input, never as data (§15)", async () => {
    const res = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(["https://example.com"]),
      })
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("INVALID_BODY");
  });
});
