import { describe, it, expect } from "vitest";
import { classifyNetworkError, FetchError } from "@/lib/seo/fetcher";

function netErr(code: string, msg = "fetch failed") {
  const cause = new Error(msg) as unknown as Record<string, unknown>;
  cause.code = code;
  return new Error("fetch failed", { cause });
}

describe("classifyNetworkError", () => {
  it("classifies DNS failures", () => {
    expect(classifyNetworkError(netErr("ENOTFOUND")).code).toBe("DNS_FAILURE");
    expect(classifyNetworkError(netErr("EAI_AGAIN")).code).toBe("DNS_FAILURE");
  });

  it("classifies TLS failures", () => {
    expect(
      classifyNetworkError(netErr("ERR_TLS_CERT_ALTNAME_INVALID", "cert mismatch")).code
    ).toBe("TLS_FAILURE");
  });

  it("classifies refused and reset connections", () => {
    expect(classifyNetworkError(netErr("ECONNREFUSED")).code).toBe("CONNECTION_REFUSED");
    expect(classifyNetworkError(netErr("ECONNRESET")).code).toBe("CONNECTION_RESET");
  });

  it("classifies timeouts (AbortError)", () => {
    const e = new DOMException("This operation was aborted", "AbortError");
    expect(classifyNetworkError(e).code).toBe("TIMEOUT");
  });

  it("falls back to NETWORK_FAILURE", () => {
    expect(classifyNetworkError(new Error("weird")).code).toBe("NETWORK_FAILURE");
  });

  it("extracts cause hostname", () => {
    const e = new Error("fetch failed", {
      cause: Object.assign(new Error("x"), { code: "ENOTFOUND", hostname: "nope.example" }),
    });
    const r = classifyNetworkError(e);
    expect(r.cause.hostname).toBe("nope.example");
  });

  it("FetchError carries internalCode", () => {
    const fe = new FetchError("x", 502, "msg", "DNS_FAILURE");
    expect(fe.internalCode).toBe("DNS_FAILURE");
  });
});
