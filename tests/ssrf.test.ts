import { describe, it, expect } from "vitest";
import {
  isIpSafe,
  isPrivateIPv4,
  isPrivateIPv6,
  expandIpv6,
  validateAndNormalizeUrl,
  validateResolvedRecords,
} from "../src/lib/security/ssrf";

describe("SSRF & URL Security Tests", () => {
  it("accepts valid public HTTP/HTTPS URLs", () => {
    const res = validateAndNormalizeUrl("https://example.com");
    expect(res.isValid).toBe(true);
    expect(res.domain).toBe("example.com");
    expect(res.normalizedUrl).toBe("https://example.com/");
  });

  it("prepends https protocol if missing", () => {
    const res = validateAndNormalizeUrl("linear.app");
    expect(res.isValid).toBe(true);
    expect(res.normalizedUrl).toBe("https://linear.app/");
  });

  it("blocks localhost and localdomain", () => {
    expect(validateAndNormalizeUrl("http://localhost:3000").isValid).toBe(false);
    expect(validateAndNormalizeUrl("http://localhost.localdomain").isValid).toBe(false);
    expect(validateAndNormalizeUrl("http://app.local").isValid).toBe(false);
  });

  describe("IPv4 classification", () => {
    it("blocks loopback (127.0.0.0/8)", () => {
      expect(validateAndNormalizeUrl("http://127.0.0.1").isValid).toBe(false);
      expect(validateAndNormalizeUrl("http://127.8.9.1:8080").isValid).toBe(false);
      expect(isIpSafe("127.0.0.1")).toBe(false);
      expect(isIpSafe("127.255.255.254")).toBe(false);
    });

    it("blocks RFC1918 private ranges", () => {
      for (const ip of ["10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.0.1", "192.168.100.100"]) {
        expect(isIpSafe(ip), ip).toBe(false);
        expect(validateAndNormalizeUrl(`http://${ip}`).isValid, ip).toBe(false);
      }
      // Adjacent public ranges must remain allowed.
      expect(isIpSafe("172.32.0.1")).toBe(true);
      expect(isIpSafe("192.169.0.1")).toBe(true);
      expect(isIpSafe("11.0.0.1")).toBe(true);
    });

    it("blocks link-local and cloud metadata (169.254.0.0/16)", () => {
      expect(validateAndNormalizeUrl("http://169.254.169.254/latest/meta-data/").isValid).toBe(false);
      expect(isIpSafe("169.254.0.5")).toBe(false);
    });

    it("blocks CGNAT (100.64.0.0/10)", () => {
      expect(isIpSafe("100.64.0.1")).toBe(false);
      expect(isIpSafe("100.127.255.254")).toBe(false);
      expect(isIpSafe("100.128.0.1")).toBe(true); // outside /10
    });

    it("blocks multicast, reserved and documentation ranges", () => {
      for (const ip of [
        "224.0.0.1", // multicast
        "239.255.255.250", // multicast
        "240.0.0.1", // reserved
        "255.255.255.255", // broadcast
        "0.0.0.0", // unspecified
        "198.18.0.1", // benchmarking
        "192.0.2.1", // TEST-NET-1
        "198.51.100.7", // TEST-NET-2
        "203.0.113.9", // TEST-NET-3
        "192.88.99.1", // deprecated 6to4 relay
      ]) {
        expect(isIpSafe(ip), ip).toBe(false);
      }
    });

    it("keeps normal public IPv4 reachable", () => {
      expect(isIpSafe("93.184.216.34")).toBe(true);
      expect(isIpSafe("142.250.185.78")).toBe(true);
      expect(isIpSafe("8.8.8.8")).toBe(true);
    });
  });

  describe("IPv6 classification", () => {
    it("blocks loopback ::1 in every notation", () => {
      expect(validateAndNormalizeUrl("http://[::1]").isValid).toBe(false);
      expect(isIpSafe("::1")).toBe(false);
      expect(isIpSafe("0:0:0:0:0:0:0:1")).toBe(false);
      expect(expandIpv6("::1")).toEqual([
        "0000", "0000", "0000", "0000", "0000", "0000", "0000", "0001",
      ]);
    });

    it("blocks unspecified ::", () => {
      expect(isIpSafe("::")).toBe(false);
    });

    it("blocks link-local fe80::/10 without blocking global 2000::/3", () => {
      expect(isIpSafe("fe80::1")).toBe(false);
      expect(isIpSafe("febf::ffff")).toBe(false);
      expect(isIpSafe("fec0::1")).toBe(false); // deprecated site-local
      // Public IPv6 must NOT be blocked wholesale.
      expect(isIpSafe("2606:2800:220:1:248:1893:25c8:1946")).toBe(true);
      expect(isIpSafe("2607:f8b0:4004:800::200e")).toBe(true);
    });

    it("blocks unique-local fc00::/7", () => {
      expect(isIpSafe("fd00::1")).toBe(false);
      expect(isIpSafe("fc00::abcd")).toBe(false);
      expect(isIpSafe("fd12:3456:789a::1")).toBe(false);
    });

    it("blocks multicast ff00::/8", () => {
      expect(isIpSafe("ff02::1")).toBe(false);
      expect(isIpSafe("ff05::1:3")).toBe(false);
    });

    it("validates embedded IPv4 of ::ffff:/96 mapped addresses", () => {
      // Mapped PRIVATE IPv4 → blocked.
      expect(isIpSafe("::ffff:10.0.0.1")).toBe(false);
      expect(isIpSafe("::ffff:127.0.0.1")).toBe(false);
      expect(isIpSafe("::ffff:192.168.1.1")).toBe(false);
      expect(isIpSafe("::ffff:169.254.169.254")).toBe(false);
      // Mapped PUBLIC IPv4 → allowed.
      expect(isIpSafe("::ffff:8.8.8.8")).toBe(true);
      expect(isIpSafe("::ffff:93.184.216.34")).toBe(true);
    });

    it("blocks tunneling ranges that embed arbitrary IPv4", () => {
      expect(isIpSafe("2002:0a00:0001::")).toBe(false); // 6to4 wrapping 10.0.0.1
      expect(isIpSafe("2001:0000:4136:e378:8000:63bf:3fff:fdd2")).toBe(false); // Teredo
      expect(isIpSafe("64:ff9b::808:808")).toBe(false); // NAT64
    });
  });

  describe("resolved-record validation (DNS rebinding)", () => {
    it("rejects any record set containing a private address", () => {
      expect(() =>
        validateResolvedRecords([
          { address: "93.184.216.34", family: 4 },
          { address: "10.0.0.5", family: 4 },
        ])
      ).toThrow(/SSRF_BLOCKED/);
    });

    it("rejects private IPv6 records", () => {
      expect(() =>
        validateResolvedRecords([{ address: "fd00::1234", family: 6 }])
      ).toThrow(/SSRF_BLOCKED/);
    });

    it("rejects IPv4-mapped-private records while accepting mapped-public", () => {
      expect(() =>
        validateResolvedRecords([{ address: "::ffff:172.16.0.9", family: 6 }])
      ).toThrow(/SSRF_BLOCKED/);
      expect(() =>
        validateResolvedRecords([{ address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 }])
      ).not.toThrow();
    });

    it("accepts fully public record sets", () => {
      expect(() =>
        validateResolvedRecords([
          { address: "93.184.216.34", family: 4 },
          { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
        ])
      ).not.toThrow();
    });

    it("treats unparseable addresses as unsafe", () => {
      expect(() =>
        validateResolvedRecords([{ address: "999.999.999.999", family: 4 }])
      ).toThrow();
    });
  });

  describe("expandIpv6", () => {
    it("expands compressed notation", () => {
      expect(expandIpv6("fe80::1")).toEqual([
        "fe80", "0000", "0000", "0000", "0000", "0000", "0000", "0001",
      ]);
    });

    it("handles embedded dotted-quad tails", () => {
      const groups = expandIpv6("::ffff:192.168.0.1")!;
      expect(groups.slice(6)).toEqual(["c0a8", "0001"]);
    });

    it("returns null for garbage", () => {
      expect(expandIpv6("nope")).toBeNull();
      expect(expandIpv6("::::")).toBeNull();
      expect(expandIpv6("1:2:3:4:5:6:7:8:9")).toBeNull();
    });
  });

  it("rejects non-http protocols", () => {
    expect(validateAndNormalizeUrl("ftp://files.example.com").isValid).toBe(false);
    expect(validateAndNormalizeUrl("file:///etc/passwd").isValid).toBe(false);
    expect(validateAndNormalizeUrl("javascript:alert(1)").isValid).toBe(false);
  });
});
