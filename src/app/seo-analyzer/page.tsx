import type { Metadata } from "next";
import { analyzerMetadata } from "@/content/analyzer-pages";
import { AnalyzerPageView } from "@/components/analyzer/analyzer-page-view";

export const metadata: Metadata = analyzerMetadata("seo-analyzer");

export default function SeoAnalyzerPage() {
  return <AnalyzerPageView slug="seo-analyzer" />;
}
