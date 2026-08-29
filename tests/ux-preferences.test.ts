import { describe, expect, it } from "vitest";
import { parseUxPreferences, serializeUxPreferences, uxPreferencesCookieOptions, UX_PREFERENCES_MAX_AGE_SECONDS } from "../src/lib/ux-preferences";

describe("UX preference cookie", () => {
  it("stores only the selected public resource view with deliberate attributes", () => {
    const cookie = serializeUxPreferences({ resourceView: "geo" }, true);
    expect(cookie).toContain("rankly_preferences=");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain(`Max-Age=${UX_PREFERENCES_MAX_AGE_SECONDS}`);
    expect(cookie).not.toContain("HttpOnly");
    expect(uxPreferencesCookieOptions(true)).toEqual(expect.objectContaining({ path: "/", sameSite: "lax", secure: true, httpOnly: false }));
  });

  it("rejects unknown or malformed preference payloads", () => {
    expect(parseUxPreferences(encodeURIComponent('{"resourceView":"seo"}'))).toEqual({ resourceView: "seo" });
    expect(parseUxPreferences(encodeURIComponent('{"resourceView":"email"}'))).toEqual({});
    expect(parseUxPreferences("not-json")).toEqual({});
  });
});
