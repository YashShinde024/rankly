import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";

export const metadata: Metadata = analyzerMetadata("aeo-analyzer");

export default function AeoAnalyzerPage() {
  return <AnalyzerPageView slug="aeo-analyzer" />;
}
