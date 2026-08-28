import { NextRequest, NextResponse } from "next/server";
import { getAdminDb, isProductionDeployment } from "@/lib/firebase/admin";
import { consumeRateLimit, rateLimitKey } from "@/lib/firebase/firestore-repo";
import { cleanStringField } from "@/lib/api/validate";
import { pickTrustedClientIp } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";

const CATEGORIES = ["feedback", "issue", "idea", "general", "business", "other"] as const;
type Category = (typeof CATEGORIES)[number];

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
  category?: unknown;
  product?: unknown;
  company?: unknown; // honeypot
}

// Layer 1 — fast per-instance pre-filter (cheap, best-effort).
// Layer 2 (below) — DISTRIBUTED Firestore-backed limiter is authoritative:
// in-process Maps cannot enforce limits across Vercel instances.
const ipHits = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;

function checkRate(ip: string): boolean {
  const now = Date.now();
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    ipHits.set(ip, hits);
    return false;
  }
  hits.push(now);
  ipHits.set(ip, hits);
  return true;
}

function extractIp(req: NextRequest): string {
  // Shared trusted-order extraction (x-real-ip → x-forwarded-for → cf-ip),
  // identical to the audit limiter — single source of truth, no drift.
  return pickTrustedClientIp(req.headers);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  // 0. Request-size gate BEFORE any parsing (Phase 2 Step 5 §2).
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 16 * 1024) {
    return NextResponse.json(
      { success: false, error: "PAYLOAD_TOO_LARGE", message: "Message payload too large." },
      { status: 413 }
    );
  }

  // 1. Rate limiting
  if (!checkRate(extractIp(req))) {
    return NextResponse.json(
      { success: false, error: "RATE_LIMITED", message: "Too many messages sent recently. Please try again later." },
      { status: 429 }
    );
  }
  // 1b. Distributed authoritative window: 5 messages / IP / hour across ALL
  // instances. FAILURE POLICY (explicit, Phase 2 §12): on limiter
  // infrastructure failure we fall back to the in-memory layer above and log
  // loudly — contact delivery is availability-sensitive and honeypot +
  // validation + server-only storage still bound abuse.
  const dist = await consumeRateLimit(rateLimitKey("contact-ip", extractIp(req)), MAX_PER_WINDOW, WINDOW_MS);
  if (dist === null) {
    if (isProductionDeployment()) {
      console.error("[POST /api/contact] Distributed limiter unavailable — failing closed.");
      return NextResponse.json(
        { success: false, error: "RATE_LIMITER_UNAVAILABLE", message: "Contact protection is temporarily unavailable. Please try again shortly." },
        { status: 503 }
      );
    }
    console.warn("[POST /api/contact] Distributed limiter unavailable in local development; using instance-local fallback only.");
  } else if (!dist.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "RATE_LIMITED",
        message: "Too many messages sent recently. Please try again later.",
        retryAfter: dist.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(dist.retryAfterSeconds) } }
    );
  }

  // 2. Parse & validate
  let body: ContactPayload;
  try {
    body = (await req.json()) as ContactPayload;
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_JSON", message: "Malformed request." },
      { status: 400 }
    );
  }

  // Honeypot: silently accept bot submissions without delivering
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ success: true }, { status: 200 });
  }

  // cleanStringField strips control characters and collapses whitespace —
  // prevents control-char abuse and header-shaping via submitted values.
  const name = cleanStringField(body.name, { min: 2, max: 80 }) ?? "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
  const subject = cleanStringField(body.subject, { max: 120 }) ?? "";
  const message =
    typeof body.message === "string"
      ? body.message.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 2000)
      : "";
  const category = CATEGORIES.includes(body.category as Category) ? (body.category as Category) : "general";

  const fieldErrors: Record<string, string> = {};
  if (name.length < 2) fieldErrors.name = "Please enter your name (2–80 characters).";
  if (!EMAIL_RE.test(email)) fieldErrors.email = "Please enter a valid email address.";
  if (message.length < 10) fieldErrors.message = "Message must be between 10 and 2000 characters.";

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { success: false, error: "VALIDATION_FAILED", fieldErrors },
      { status: 400 }
    );
  }

  // `product` NEVER influences routing, authorization, or storage access; it
  // is stored as a constant internal value.
  const record = {
    product: "Rankly",
    name,
    email,
    subject: subject || `(No subject) — ${category}`,
    category,
    message,
    receivedAt: new Date().toISOString(),
  };

  // 3. Delivery: Resend email when configured…
  const resendKey = process.env.RESEND_API_KEY;
  const contactTo = process.env.CONTACT_EMAIL_TO;

  if (resendKey && contactTo) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.CONTACT_EMAIL_FROM || "Rankly Contact <onboarding@resend.dev>",
          to: [contactTo],
          reply_to: email,
          subject: `[Rankly · ${category}] ${record.subject}`,
          text: `From: ${name} <${email}>\nCategory: ${category}\n\n${message}`,
        }),
      });
      if (!res.ok) throw new Error(`Resend responded ${res.status}`);
      return NextResponse.json({ success: true }, { status: 200 });
    } catch (err) {
      console.error("[POST /api/contact] Email delivery failed:", err);
      // Fall through to durable archive so the message is never lost
    }
  }

  // 4. Durable archive — Firestore ONLY (server-only collection per
  // firestore.rules; PII never publicly readable). The legacy PUBLIC Blob
  // fallback was REMOVED deliberately (Phase 2 Step 3 §14): contact records
  // contain name/email/message and must never land in publicly-accessible
  // storage, regardless of how unguessable the key is.
  try {
    const db = getAdminDb();
    if (db) {
      await db.collection("contactMessages").add({
        ...record,
        receivedAt: new Date(record.receivedAt),
      });
      return NextResponse.json({ success: true }, { status: 200 });
    }

    return NextResponse.json(
      {
        success: false,
        error: "DELIVERY_UNAVAILABLE",
        message:
          "The contact inbox isn't configured right now. Please reach us at nyxen.in meanwhile.",
      },
      { status: 503 }
    );
  } catch (err) {
    console.error("[POST /api/contact] Archive failed:", err);
    return NextResponse.json(
      {
        success: false,
        error: "DELIVERY_FAILED",
        message: "Your message couldn't be delivered right now. Please try again shortly.",
      },
      { status: 503 }
    );
  }
}
