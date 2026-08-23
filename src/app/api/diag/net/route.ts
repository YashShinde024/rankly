import { NextRequest, NextResponse } from "next/server";
import dns from "dns";
import net from "net";
import { classifyNetworkError } from "@/lib/seo/fetcher";
import { validateAndNormalizeUrl } from "@/lib/security/ssrf";

export const dynamic = "force-dynamic";

/**
 * GET /api/diag/net?url=https://example.com
 *
 * Production outbound-connectivity diagnostic. Runs in the SAME serverless
 * runtime as /api/audit and answers, for a KNOWN test domain:
 *   - Vercel region / deployment environment
 *   - DNS resolution (all A/AAAA records)
 *   - TCP connect (raw socket)
 *   - TLS handshake + HTTP response (classified fetch)
 *   - elapsed time per phase
 *   - Node/Undici error cause code
 *
 * Abuse safety: ONLY a fixed allowlist of public diagnostic domains is
 * permitted; no user-controlled arbitrary targets, no response bodies, and no
 * secrets or request headers are ever logged or returned.
 */

const ALLOWED_HOSTS = new Set([
  "example.com",
  "google.com",
  "github.com",
  "vercel.com",
  "nychat.nyxen.app",
  "rankly.nyxen.in",
]);

function timed<T>(p: Promise<T>): Promise<{ ms: number; value?: T; error?: unknown }> {
  const start = Date.now();
  return p.then(
    (value) => ({ ms: Date.now() - start, value }),
    (error) => ({ ms: Date.now() - start, error })
  );
}

async function dnsLookup(hostname: string) {
  const res = await timed(dns.promises.lookup(hostname, { all: true, verbatim: true }));
  if (res.error || !res.value) {
    const cause =
      res.error instanceof Error && res.error.cause instanceof Error
        ? (res.error.cause as unknown as { code?: string }).code
        : undefined;
    return { ok: false, ms: res.ms, code: cause ?? (res.error instanceof Error ? res.error.message : "UNKNOWN") };
  }
  return {
    ok: true,
    ms: res.ms,
    addresses: res.value.map((r) => ({
      // Only classification-relevant properties — never raw internal data.
      family: r.family,
      public: isPublicIp(r.address),
    })),
  };
}

function isPublicIp(ip: string): boolean {
  if (net.isIP(ip) === 4) {
    return !/^0\.|^10\.|^127\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^192\.168\.|^224\.|^240\./.test(ip);
  }
  if (net.isIP(ip) === 6) {
    const lower = ip.toLowerCase();
    if (/^::1$/.test(lower) || lower === "::") return false;
    if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) return false;
    const mapped = lower.match(/^::ffff:(.+)$/);
    if (mapped) return isPublicIp(mapped[1]);
    return true;
  }
  return false;
}

function tcpConnect(host: string, port: number): Promise<{ ok: boolean; ms: number; error?: string }> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const done = (ok: boolean, error?: string) => {
      socket.destroy();
      resolve({ ok, ms: Date.now() - start, error });
    };
    socket.setTimeout(5000);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false, "ETIMEDOUT"));
    socket.once("error", (err: NodeJS.ErrnoException) => done(false, err.code ?? err.message));
    socket.connect(port, host);
  });
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url") ?? "https://example.com/";
  const validation = validateAndNormalizeUrl(raw);
  if (!validation.isValid || !validation.domain || !validation.fetchUrl) {
    return NextResponse.json({ success: false, error: "INVALID_URL" }, { status: 400 });
  }

  // Hard allowlist — this endpoint exists to prove platform connectivity,
  // not to become an open SSRF relay.
  if (!ALLOWED_HOSTS.has(validation.domain)) {
    return NextResponse.json(
      {
        success: false,
        error: "HOST_NOT_ALLOWED",
        allowedHosts: [...ALLOWED_HOSTS],
      },
      { status: 403 }
    );
  }

  const hostname = validation.domain;
  const started = Date.now();

  // Phase 1: DNS
  const dnsResult = await dnsLookup(hostname);

  // Phase 2: TCP (to port 443 of the FIRST resolved address, when available)
  let tcp: { ok: boolean; ms: number; error?: string } | null = null;
  if (dnsResult.ok) {
    tcp = await tcpConnect(hostname, 443);
  }

  // Phase 3: TLS + HTTP via fetch (classification identical to /api/audit)
  const fetchStart = Date.now();
  let httpPhase: Record<string, unknown>;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(validation.fetchUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
      headers: { "User-Agent": "RanklyBot-Diag/1.0" },
    });
    // Drain nothing — just close.
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    httpPhase = {
      ok: true,
      ms: Date.now() - fetchStart,
      status: res.status,
      contentType: res.headers.get("content-type"),
    };
  } catch (err) {
    const { code, cause } = classifyNetworkError(err);
    httpPhase = {
      ok: false,
      ms: Date.now() - fetchStart,
      failureCode: code,
      rawCauseCode: cause.code,
      syscall: cause.syscall ?? null,
    };
  } finally {
    clearTimeout(timer);
  }

  const overall = {
    region: process.env.VERCEL_REGION ?? "local",
    deploymentEnv: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    nodeMajor: process.version.split(".")[0],
    hostname,
    totalMs: Date.now() - started,
    dns: dnsResult,
    tcp443: tcp,
    http: httpPhase,
    verdict:
      httpPhase.ok === true
        ? "OUTBOUND_OK"
        : dnsResult.ok === false
          ? `DNS_FAILURE (${dnsResult.code})`
          : ((httpPhase.failureCode as string) ?? "UNKNOWN"),
  };

  console.log("[diag/net]", JSON.stringify({ ...overall, hostname }));
  return NextResponse.json({ success: true, diagnostic: overall }, { status: 200 });
}
