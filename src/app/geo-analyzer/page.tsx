import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";

export const metadata: Metadata = analyzerMetadata("geo-analyzer");

export default function GeoAnalyzerPage() {
  return <AnalyzerPageView slug="geo-analyzer" />;
}
