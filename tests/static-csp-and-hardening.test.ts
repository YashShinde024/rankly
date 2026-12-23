// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { parseHtml } from "@/lib/seo/parser";
import { POST as postCspReport } from "@/app/api/csp-report/route";
import { GET as getVerified } from "@/app/api/verified/route";
import { GET as getCertificate } from "@/app/api/certificates/[id]/route";

const mockListVerifiedSites = vi.fn();
const mockResolveVerifiedCertificate = vi.fn();

vi.mock("@/lib/certification/records", () => ({
  listVerifiedSites: (...args: unknown[]) => mockListVerifiedSites(...args),
}));

vi.mock("@/lib/certification/resolver", () => ({
  resolveVerifiedCertificate: (...args: unknown[]) => mockResolveVerifiedCertificate(...args),
}));

describe("CSP report sink hardening (/api/csp-report)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects non-csp-report Content-Type with 415", async () => {
    const req = new NextRequest("https://rankly.nyxen.in/api/csp-report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await postCspReport(req);
    expect(res.status).toBe(415);
  });

  it("rejects oversized Content-Length bodies with 413", async () => {
    const req = new NextRequest("https://rankly.nyxen.in/api/csp-report", {
      method: "POST",
      headers: {
        "content-type": "application/csp-report",
        "content-length": "99999",
      },
      body: "{}",
    });
    const res = await postCspReport(req);
    expect(res.status).toBe(413);
  });

  it("rejects oversized streamed bodies without Content-Length with 413", async () => {
    const bigPayload = JSON.stringify({
      "csp-report": {
        "violated-directive": "script-src",
        "blocked-uri": "https://evil.example/" + "a".repeat(5000),
      },
    });
    const req = new NextRequest("https://rankly.nyxen.in/api/csp-report", {
      method: "POST",
      headers: { "content-type": "application/csp-report" },
      body: bigPayload,
    });
    const res = await postCspReport(req);
    expect(res.status).toBe(413);
  });

  it("deduplicates identical violations within the window and returns 204", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const makeReq = () =>
      new NextRequest("https://rankly.nyxen.in/api/csp-report", {
        method: "POST",
        headers: { "content-type": "application/csp-report" },
        body: JSON.stringify({
          "csp-report": {
            "violated-directive": "script-src-elem",
            "blocked-uri": "https://dedup-test.example/script.js?secret=123",
            "document-uri": "https://rankly.nyxen.in/private/path?token=xyz",
          },
        }),
      });

    const r1 = await postCspReport(makeReq());
    const r2 = await postCspReport(makeReq());
    expect(r1.status).toBe(204);
    expect(r2.status).toBe(204);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = warnSpy.mock.calls[0].join(" ");
    expect(logged).toContain("https://dedup-test.example");
    expect(logged).not.toContain("secret=123");
    expect(logged).not.toContain("token=xyz");
  });
});

describe("Public verification API Cache-Control boundaries", () => {
  beforeEach(() => {
    mockListVerifiedSites.mockReset();
    mockResolveVerifiedCertificate.mockReset();
  });

  it("GET /api/verified applies bounded public cache on 200 and no-store on 503", async () => {
    mockListVerifiedSites.mockResolvedValueOnce([]);
    const okRes = await getVerified();
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toContain("s-maxage=60");
    expect(okRes.headers.get("Cache-Control")).toContain("stale-while-revalidate=120");

    mockListVerifiedSites.mockRejectedValueOnce(new Error("firestore down"));
    const errRes = await getVerified();
    expect(errRes.status).toBe(503);
    expect(errRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("GET /api/certificates/[id] caches with must-revalidate on 200, short TTL on 404/409/410, no-store on 503", async () => {
    mockResolveVerifiedCertificate.mockResolvedValueOnce({
      status: "valid",
      view: { certificateId: "RKL-CERT-0000000000000001", domain: "example.com" },
    });
    const r200 = await getCertificate(new NextRequest("https://rankly.nyxen.in/api/certificates/example.com"), {
      params: Promise.resolve({ id: "example.com" }),
    });
    expect(r200.status).toBe(200);
    expect(r200.headers.get("Cache-Control")).toContain("must-revalidate");
    expect(r200.headers.get("Cache-Control")).not.toContain("stale-while-revalidate");

    mockResolveVerifiedCertificate.mockResolvedValueOnce({
      status: "invalid",
      httpStatus: 410,
      diagnostic: "AUDIT_EXPIRED",
    });
    const r410 = await getCertificate(new NextRequest("https://rankly.nyxen.in/api/certificates/expired.com"), {
      params: Promise.resolve({ id: "expired.com" }),
    });
    expect(r410.status).toBe(410);
    expect(r410.headers.get("Cache-Control")).toContain("s-maxage=60");

    mockResolveVerifiedCertificate.mockResolvedValueOnce({
      status: "invalid",
      httpStatus: 409,
      diagnostic: "CERTIFICATION_SUPERSEDED",
    });
    const r409 = await getCertificate(new NextRequest("https://rankly.nyxen.in/api/certificates/old.com"), {
      params: Promise.resolve({ id: "old.com" }),
    });
    expect(r409.status).toBe(409);
    expect(r409.headers.get("Cache-Control")).toContain("s-maxage=60");

    mockResolveVerifiedCertificate.mockResolvedValueOnce({
      status: "invalid",
      httpStatus: 404,
      diagnostic: "CERTIFICATE_NOT_FOUND",
    });
    const r404 = await getCertificate(new NextRequest("https://rankly.nyxen.in/api/certificates/missing.com"), {
      params: Promise.resolve({ id: "missing.com" }),
    });
    expect(r404.status).toBe(404);
    expect(r404.headers.get("Cache-Control")).toContain("s-maxage=30");

    mockResolveVerifiedCertificate.mockResolvedValueOnce({
      status: "invalid",
      httpStatus: 503,
      diagnostic: "SERVICE_UNAVAILABLE",
    });
    const r503 = await getCertificate(new NextRequest("https://rankly.nyxen.in/api/certificates/down.com"), {
      params: Promise.resolve({ id: "down.com" }),
    });
    expect(r503.status).toBe(503);
    expect(r503.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("parseHtml single-pass heading & JSON-LD parity", () => {
  it("extracts headings h1-h6, tree order, question counts, and flattened JSON-LD identically", () => {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Rankly Test Fixture Page for Audit Parity</title>
  <meta name="description" content="Complete test fixture verifying single-pass heading and JSON-LD extraction parity." />
  <link rel="canonical" href="https://example.com/guide" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "name": "Example Corp",
        "sameAs": ["https://github.com/example", "https://x.com/example"]
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": "How does parity work?",
            "acceptedAnswer": { "@type": "Answer", "text": "It checks every single output field deterministically." }
          }
        ]
      }
    ]
  }
  </script>
  <script type="application/ld+json">{broken json</script>
</head>
<body>
  <h1>Main Guide Title</h1>
  <h2>How does parity work?</h2>
  <p>This is a detailed explanatory paragraph that exceeds eighty characters in length so it forms a complete answer block.</p>
  <h3>Nested Section</h3>
  <h4>Deep Level</h4>
  <h5>Level Five</h5>
  <h6>Level Six</h6>
  <h2>Overview</h2>
  <p>Additional body text for structure checks.</p>
  <details><summary>How does parity work?</summary><p>It checks every single output field deterministically.</p></details>
</body>
</html>`;

    const doc = parseHtml(html, "https://example.com/guide");
    expect(doc.h1s).toEqual(["Main Guide Title"]);
    expect(doc.h2s).toEqual(["How does parity work?", "Overview"]);
    expect(doc.h3s).toEqual(["Nested Section"]);
    expect(doc.h4s).toEqual(["Deep Level"]);
    expect(doc.h5s).toEqual(["Level Five"]);
    expect(doc.h6s).toEqual(["Level Six"]);
    expect(doc.headingTree.map((h) => h.level)).toEqual([1, 2, 3, 4, 5, 6, 2]);
    expect(doc.questionHeadingsCount).toBe(1);
    expect(doc.hasOrganizationSchema).toBe(true);
    expect(doc.sameAsCount).toBe(2);
    expect(doc.faqSchemaDetected).toBe(true);
    expect(doc.invalidJsonLdCount).toBe(1);
    expect(doc.faqSchemaEntries).toEqual([
      {
        question: "How does parity work?",
        answer: "It checks every single output field deterministically.",
      },
    ]);
    expect(doc.answerBlocksCount).toBe(1);
  });
});
