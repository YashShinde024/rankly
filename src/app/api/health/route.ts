import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/firebase/admin";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "Rankly SEO Intelligence API",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      checks: {
        ssrfProtection: "active",
        deterministicEngine: "active",
        aiLayer: process.env.GEMINI_API_KEY ? "gemini-enabled" : "deterministic-fallback",
        // Deployment diagnostics (booleans only — never expose values):
        firestoreAdmin: isAdminConfigured(),
        legacyBlobStore: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
        contactEmail: Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_EMAIL_TO),
      },
    },
    { status: 200 }
  );
}

