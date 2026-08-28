import { afterEach, describe, expect, it } from "vitest";

import { isCooldownBypassDomain } from "@/lib/security/cooldown-bypass";

const originalAllowlist = process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;

afterEach(() => {
  if (originalAllowlist === undefined) {
    delete process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;
  } else {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = originalAllowlist;
  }
});

describe("isCooldownBypassDomain", () => {
  it("allows only exact configured hostnames after case and trailing-dot normalization", () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS =
      "nychat.nyxen.in,rankly.nyxen.in,nyxen.in,venzai.tech";

    expect(isCooldownBypassDomain("nychat.nyxen.in")).toBe(true);
    expect(isCooldownBypassDomain("RANKLY.NYXEN.IN.")).toBe(true);
    expect(isCooldownBypassDomain("nyxen.in")).toBe(true);
    expect(isCooldownBypassDomain("venzai.tech")).toBe(true);
  });

  it("rejects lookalikes and www unless it is explicitly allowlisted", () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS =
      "nychat.nyxen.in,rankly.nyxen.in,nyxen.in,venzai.tech";

    expect(isCooldownBypassDomain("www.nyxen.in")).toBe(false);
    expect(isCooldownBypassDomain("evilnyxen.in")).toBe(false);
    expect(isCooldownBypassDomain("nyxen.in.evil.com")).toBe(false);
    expect(isCooldownBypassDomain("rankly.nyxen.in.evil.com")).toBe(false);
  });

  it("defaults to an empty allowlist", () => {
    delete process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;

    expect(isCooldownBypassDomain("nyxen.in")).toBe(false);
  });
});
