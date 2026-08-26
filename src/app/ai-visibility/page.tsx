import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";

export const metadata: Metadata = analyzerMetadata("ai-visibility");

export default function AiVisibilityPage() {
  return <AnalyzerPageView slug="ai-visibility" />;
}
