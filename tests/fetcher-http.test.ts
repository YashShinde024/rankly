import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchWebsite, FetchError } from "@/lib/seo/fetcher";

/**
 * Response-type matrix for the production crawler:
 * every target-side outcome must be classified correctly and must never be
 * misreported as a networking failure.
 *
 * The DNS-pinning layer is mocked out so these tests are fully hermetic —
 * the pinning itself is exercised by tests/ssrf.test.ts (pure classification)
 * and by manual production verification.
 */

// Hermetic: skip live DNS resolution inside the crawler.
vi.mock("@/lib/security/ssrf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/ssrf")>();
  return {
    ...actual,
    assertResolvableAndSafe: async () => [{ address: "93.184.216.34", family: 4 as const }],
  };
});

// Hermetic: pass straight through to the (stubbed) global fetch.
vi.mock("@/lib/security/safe-dispatch", () => ({
  fetchWithPinnedDns: async (url: string, init: RequestInit) => {
    const response = await fetch(url, init);
    return { response, dispatcher: { destroy: () => {} } };
  },
}));

function htmlResponse(status = 200, body = "<html><body>hi</body></html>") {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
    body: null,
    text: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchWebsite response-type matrix", () => {
  it("honors an exhausted request-level deadline before connecting", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      fetchWebsite("https://example.com", { deadlineMs: Date.now() - 1 })
    ).rejects.toMatchObject({ internalCode: "TIMEOUT", statusCode: 408 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a result for 200 HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => htmlResponse(200))
    );
    const res = await fetchWebsite("https://example.com");
    expect(res.status).toBe(200);
    expect(res.html).toContain("hi");
  });

  it("follows an HTTPS→HTTPS redirect", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 301,
        statusText: "Moved",
        headers: new Headers({ location: "https://www.example.com/" }),
        body: null,
      })
      .mockResolvedValueOnce(htmlResponse(200));
    vi.stubGlobal("fetch", fetchMock);
    const res = await fetchWebsite("https://example.com");
    expect(res.status).toBe(200);
    expect(res.redirectCount).toBe(1);
    expect(res.finalUrl).toContain("https://www.example.com");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("blocks HTTPS→HTTP downgrade redirects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 302,
        statusText: "Found",
        headers: new Headers({ location: "http://insecure.example.com/" }),
        body: null,
      }))
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "REDIRECT_ERROR",
    });
  });

  it("blocks redirects toward private/internal addresses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 302,
        statusText: "Found",
        headers: new Headers({ location: "http://169.254.169.254/latest/meta-data/" }),
        body: null,
      }))
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "SSRF_BLOCKED",
    });
  });

  it("blocks literal private targets before any network I/O", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const target of [
      "http://127.0.0.1",
      "http://10.0.0.1",
      "http://192.168.1.1",
      "http://169.254.169.254",
      "http://[::1]",
      "http://localhost",
    ]) {
      await expect(fetchWebsite(target)).rejects.toMatchObject({
        internalCode: "SSRF_BLOCKED",
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("detects redirect loops", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 302,
        statusText: "Found",
        headers: new Headers({ location: "https://example.com/loop" }),
        body: null,
      }))
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "REDIRECT_ERROR",
      message: expect.stringContaining("redirect"),
    });
  });

  it("aborts a stalled body and classifies it as TIMEOUT", { timeout: 15_000 }, async () => {
    // Stream that respects the abort signal (like undici does): once the
    // body deadline fires, in-flight read() rejects with an AbortError.
    let capturedSignal: AbortSignal | null = null;
    const stalled = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (capturedSignal?.aborted) {
          controller.error(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (capturedSignal?.aborted) {
          controller.error(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
          return;
        }
        controller.enqueue(new TextEncoder().encode("<html>"));
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        capturedSignal = init.signal ?? null;
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({ "content-type": "text/html" }),
          body: stalled,
        };
      })
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "TIMEOUT",
    });
  });

  it("rejects oversized streaming bodies as TOO_LARGE", async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(0x61); // 1MB of "a"
    let sent = 0;
    const oversized = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent < 4) {
          controller.enqueue(chunk);
          sent++;
        } else {
          controller.close();
        }
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: new Headers({ "content-type": "text/html" }),
        body: oversized,
      }))
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "TOO_LARGE",
    });
  });

  it("classifies target 403 as HTTP_ERROR (not a network failure)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => htmlResponse(403, "<html>Forbidden</html>"))
    );
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "HTTP_ERROR",
      statusCode: 422,
    });
  });

  it("classifies target 404 and 500 as HTTP_ERROR", async () => {
    for (const status of [404, 500]) {
      vi.stubGlobal("fetch", vi.fn(async () => htmlResponse(status)));
      await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
        internalCode: "HTTP_ERROR",
      });
    }
  });

  it("classifies unsupported content types as INVALID_CONTENT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: new Headers({ "content-type": "application/octet-stream" }),
        body: null,
        text: async () => "binary",
      }))
    );
    await expect(fetchWebsite("https://example.com/file")).rejects.toMatchObject({
      internalCode: "INVALID_CONTENT",
    });
  });

  it("classifies empty HTML bodies as EMPTY_RESPONSE", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlResponse(200, "   ")));
    await expect(fetchWebsite("https://example.com")).rejects.toMatchObject({
      internalCode: "EMPTY_RESPONSE",
    });
  });

  it("classifies DNS-level fetch exceptions as DNS_FAILURE", async () => {
    const cause = Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("fetch failed", { cause });
      })
    );
    try {
      await fetchWebsite("https://this-domain-does-not-exist-rankly-test.invalid");
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(FetchError);
      expect((err as FetchError).internalCode).toBe("DNS_FAILURE");
    }
  });

  it("rejects invalid URLs before any network I/O", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchWebsite("not a url at all !!!")).rejects.toBeInstanceOf(FetchError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
