import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { headers } from "next/headers";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";
import { CSP_NONCE_HEADER } from "@/lib/csp/policy";

export const metadata: Metadata = analyzerMetadata("ai-visibility");

export default async function AiVisibilityPage() {
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
  return <AnalyzerPageView slug="ai-visibility" nonce={nonce} />;
}
