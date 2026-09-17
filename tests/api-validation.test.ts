import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import {
  cleanStringField,
  isValidEmailFormat,
  normalizeAuditIdParam,
  readJsonBody,
} from "@/lib/api/validate";
import { mapAuthError, mapResetAuthError } from "@/lib/firebase/errors";

/* ------------------------------------------------------------------ */
/*  Report ID parameter gate (§7)                                      */
/* ------------------------------------------------------------------ */

describe("normalizeAuditIdParam", () => {
  it("accepts well-formed RKL IDs (case-insensitive)", () => {
    expect(normalizeAuditIdParam("RKL-A1B2C3D4E5F6")).toBe("RKL-A1B2C3D4E5F6");
    expect(normalizeAuditIdParam("rkl-a1b2c3d4e5f6")).toBe("RKL-A1B2C3D4E5F6");
    expect(normalizeAuditIdParam("rkl-a1b2c3d4e5f60718293a4b5c")).toBe("RKL-A1B2C3D4E5F60718293A4B5C");
  });

  it("accepts legacy 6-hex refs and the demo route", () => {
    expect(normalizeAuditIdParam("84AD35")).toBe("RKL-84AD35");
    expect(normalizeAuditIdParam("demo")).toBe("demo");
  });

  it("rejects path traversal and encoded structures", () => {
    expect(normalizeAuditIdParam("../../etc/passwd")).toBeNull();
    expect(normalizeAuditIdParam("%2e%2e%2f%2e%2e%2fetc")).toBeNull();
    expect(normalizeAuditIdParam("..%2F..%2Fsecret")).toBeNull();
    expect(normalizeAuditIdParam("audits/some-doc")).toBeNull();
  });

  it("rejects oversized, empty, and arbitrary strings", () => {
    expect(normalizeAuditIdParam("a".repeat(65))).toBeNull();
    expect(normalizeAuditIdParam("")).toBeNull();
    expect(normalizeAuditIdParam("drop-table-users")).toBeNull();
    // Wrong-length RKL shapes are rejected too.
    expect(normalizeAuditIdParam("RKL-12345")).toBeNull();
    expect(normalizeAuditIdParam("RKL-1234567890ABCDEF")).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/*  Field sanitization (§5)                                            */
/* ------------------------------------------------------------------ */

describe("cleanStringField", () => {
  it("strips control characters and collapses whitespace", () => {
    expect(cleanStringField("hello\u0000\u001fworld")).toBe("hello world");
    expect(cleanStringField("  spaced \t out\n\nvalue ")).toBe("spaced out value");
  });

  it("enforces bounds", () => {
    expect(cleanStringField("ab", { min: 3 })).toBeNull();
    expect(cleanStringField("x".repeat(81), { max: 80 })).toBeNull();
    expect(cleanStringField("ok", { min: 1, max: 10 })).toBe("ok");
  });

  it("returns null for non-string input", () => {
    expect(cleanStringField(42)).toBeNull();
    expect(cleanStringField(null)).toBeNull();
    expect(cleanStringField({ nested: true })).toBeNull();
    expect(cleanStringField(["array"])).toBeNull();
  });
});

describe("isValidEmailFormat", () => {
  it("validates basic email shapes", () => {
    expect(isValidEmailFormat("user@example.com")).toBe(true);
    expect(isValidEmailFormat("not-an-email")).toBe(false);
    expect(isValidEmailFormat("missing@tld")).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/*  JSON body reader — size/type/content-type gates (§2/§10)           */
/* ------------------------------------------------------------------ */

function makeReq(headers: Record<string, string>, body: string): NextRequest {
  return new NextRequest("http://localhost/api/test", {
    method: "POST",
    headers,
    body,
  });
}

const JSON_HEADERS = { "content-type": "application/json" };

describe("readJsonBody", () => {
  it("accepts a plain JSON object with correct content type", async () => {
    const res = await readJsonBody(makeReq(JSON_HEADERS, '{"url":"https://example.com"}'));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toEqual({ url: "https://example.com" });
  });

  it("rejects wrong or missing Content-Type with 415", async () => {
    const wrong = await readJsonBody(
      makeReq({ "content-type": "text/plain" }, "{}")
    );
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.status).toBe(415);

    const missing = await readJsonBody(makeReq({}, "{}"));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(415);
  });

  it("rejects oversized bodies with 413 before parsing", async () => {
    const res = await readJsonBody(makeReq(JSON_HEADERS, `{"x":"${"a".repeat(100)}"}`), {
      maxBytes: 64,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(413);
  });

  it("rejects invalid JSON with 400", async () => {
    const res = await readJsonBody(makeReq(JSON_HEADERS, "{not json"));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toBe("INVALID_JSON");
    }
  });

  it("rejects arrays, null, and primitives as body (§15)", async () => {
    for (const raw of ["[]", "null", '"string"', "42"]) {
      const res = await readJsonBody(makeReq(JSON_HEADERS, raw));
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toBe("INVALID_BODY");
    }
  });
});

/* ------------------------------------------------------------------ */
/*  Enumeration-safe auth error mapping (Phase 2 §1 regression)        */
/* ------------------------------------------------------------------ */

describe("auth error mapping does not leak account existence", () => {
  const fbErr = (code: string) => Object.assign(new Error(code), { code });

  it("login: user-not-found is indistinguishable from wrong password", () => {
    expect(mapAuthError(fbErr("auth/user-not-found"))).toBe(
      mapAuthError(fbErr("auth/wrong-password"))
    );
    expect(mapAuthError(fbErr("auth/user-not-found"))).toBe(
      mapAuthError(fbErr("auth/invalid-credential"))
    );
    expect(mapAuthError(fbErr("auth/user-not-found"))).not.toMatch(/no account|exist/i);
  });

  it("reset: credential failures use the same neutral wording as success", () => {
    expect(mapResetAuthError(fbErr("auth/user-not-found"))).toMatch(
      /if an account exists/i
    );
  });
});
