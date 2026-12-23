import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";

export const metadata: Metadata = analyzerMetadata("website-analyzer");

export default function WebsiteAnalyzerPage() {
  return <AnalyzerPageView slug="website-analyzer" />;
}
