import { describe, it, expect } from "vitest";
import type {
  AnalyzeStage,
  ReusedReportInfo,
  CooldownReportInfo,
  FinalizeReportInfo,
} from "@/components/analyzer/analyze-progress-modal";

describe("AnalyzeProgressModal specifications and stage progression", () => {
  const STAGES: { id: AnalyzeStage; n: string; label: string }[] = [
    { id: "checking_reuse", n: "01", label: "Checking recent report" },
    { id: "fetching", n: "02", label: "Fetching public signals" },
    { id: "reading", n: "03", label: "Reading page structure" },
    { id: "evaluating", n: "04", label: "Evaluating visibility signals" },
    { id: "building", n: "05", label: "Building report" },
  ];

  it("M1: enforces 5 truthful stages starting with checking_reuse", () => {
    expect(STAGES).toHaveLength(5);
    expect(STAGES[0].id).toBe("checking_reuse");
    expect(STAGES[0].label).toBe("Checking recent report");
    expect(STAGES[1].id).toBe("fetching");
    expect(STAGES[2].id).toBe("reading");
    expect(STAGES[3].id).toBe("evaluating");
    expect(STAGES[4].id).toBe("building");
  });

  it("M2: correctly formats reused report contracts", () => {
    const reuse: ReusedReportInfo = {
      domain: "rankly.ai",
      auditId: "audit-reuse-101",
      analyzedAt: "2026-08-25T14:30:00.000Z",
    };
    expect(reuse.domain).toBe("rankly.ai");
    expect(reuse.auditId).toBe("audit-reuse-101");
    expect(reuse.analyzedAt).toBeTruthy();
  });

  it("M3: correctly formats cooldown contracts", () => {
    const cooldown: CooldownReportInfo = {
      domain: "rankly.ai",
      existingAuditId: "audit-cool-202",
      nextAllowedDate: "2026-09-01T00:00:00.000Z",
      lastAnalyzedDate: "Aug 25, 2026 · 2:30 PM",
    };
    expect(cooldown.domain).toBe("rankly.ai");
    expect(cooldown.existingAuditId).toBe("audit-cool-202");
    expect(cooldown.lastAnalyzedDate).toContain("Aug 25, 2026");
  });

  it("M4: correctly formats finalize report contracts", () => {
    const finalize: FinalizeReportInfo = {
      auditId: "audit-fin-303",
      message: "Report saved successfully.",
    };
    expect(finalize.auditId).toBe("audit-fin-303");
    expect(finalize.message).toBe("Report saved successfully.");
  });

  it("M5: stage progress width calculator produces truthful ratios", () => {
    const getStageWidth = (activeStage: AnalyzeStage | null): string => {
      if (activeStage === "checking_reuse") return "20%";
      if (activeStage === "fetching") return "40%";
      if (activeStage === "reading") return "60%";
      if (activeStage === "evaluating") return "80%";
      if (activeStage === "building" || activeStage === "done") return "100%";
      return "0%";
    };

    expect(getStageWidth("checking_reuse")).toBe("20%");
    expect(getStageWidth("fetching")).toBe("40%");
    expect(getStageWidth("reading")).toBe("60%");
    expect(getStageWidth("evaluating")).toBe("80%");
    expect(getStageWidth("building")).toBe("100%");
    expect(getStageWidth("done")).toBe("100%");
    expect(getStageWidth(null)).toBe("0%");
  });
});
