import { describe, it, expect } from "vitest";
import { generateDeterministicAiFallback } from "../src/lib/ai/gemini";
import { GEMINI_SYSTEM_PROMPT, buildGeminiUserPrompt, buildPraiseBlocklist } from "../src/lib/ai/prompt";
import { AuditCheck } from "../src/types/audit";

describe("AI Fallback & Synthesis Tests", () => {
  it("gracefully generates structured insights when AI is offline or key missing", () => {
    const checks: AuditCheck[] = [
      {
        id: "onpage-meta-desc",
        category: "onpage",
        area: "SEO",
        title: "Meta Description Tag",
        description: "Evaluates meta description.",
        status: "error",
        severity: "high",
        impact: "high",
        recommendation: "Add a concise description between 120-160 characters.",
      },
      {
        id: "tech-https",
        category: "technical",
        area: "SEO",
        title: "HTTPS & SSL Encryption",
        description: "Enforces SSL.",
        status: "pass",
        severity: "info",
        impact: "high",
      },
    ];

    const fallback = generateDeterministicAiFallback(
      "example.com",
      75,
      {
        technical: { category: "technical", name: "Technical SEO", score: 90, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
        onpage: { category: "onpage", name: "On-page SEO", score: 60, passedCount: 0, warningCount: 0, errorCount: 1, summary: "" },
        content: { category: "content", name: "Content", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
        social: { category: "social", name: "Social", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
        aeo: { category: "aeo", name: "AEO", score: 75, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
        geo: { category: "geo", name: "GEO", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
      },
      checks
    );

    expect(fallback.aiInsight.overview).toContain("example.com");
    expect(fallback.aiInsight.strengths.length).toBeGreaterThan(0);
    expect(fallback.recommendations.length).toBeGreaterThan(0);
    expect(fallback.recommendations[0].priority).toBe("important");
  });
});

describe("AI anti-contradiction: interpretation must match measured findings", () => {
  const slowResponse: AuditCheck[] = [
    {
      id: "tech-status",
      category: "technical",
      area: "SEO",
      title: "HTTP Status Code",
      description: "Ensures the server responds with a healthy 200 OK status.",
      status: "pass",
      severity: "info",
      impact: "high",
    },
    {
      id: "tech-response-time",
      category: "technical",
      area: "SEO",
      title: "Server Response Time",
      description: "Measures full-response latency of the analyzed page.",
      status: "error",
      severity: "high",
      impact: "high",
      value: "1351ms",
      actual: "1351ms",
    },
  ];
  const categories = {
    technical: { category: "technical", name: "Technical SEO", score: 80, passedCount: 1, warningCount: 0, errorCount: 1, summary: "" },
    onpage: { category: "onpage", name: "On-page SEO", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
    content: { category: "content", name: "Content", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
    social: { category: "social", name: "Social", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
    aeo: { category: "aeo", name: "AEO", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
    geo: { category: "geo", name: "GEO", score: 80, passedCount: 1, warningCount: 0, errorCount: 0, summary: "" },
  } as never;

  it("deterministic fallback never praises speed when response-time fails (1351ms regression)", () => {
    const fallback = generateDeterministicAiFallback("example.com", 82, categories, slowResponse);
    const text = JSON.stringify(fallback);
    expect(text).not.toMatch(/fast server response/i);
    // The 200 status may still be stated factually, without a speed claim.
    expect(
      fallback.aiInsight.strengths.some((s) => s.includes("200 OK") && !/fast/i.test(s))
    ).toBe(true);
  });

  it("deterministic fallback still praises speed when response-time genuinely passes", () => {
    const passing = slowResponse.map((c) =>
      c.id === "tech-response-time" ? { ...c, status: "pass" as const, severity: "info" as const } : c
    );
    const fallback = generateDeterministicAiFallback("example.com", 98, categories, passing);
    expect(fallback.aiInsight.strengths.some((s) => /fast server response/i.test(s))).toBe(true);
  });

  it("prompt payload blocklists failing topics with measured values", () => {
    const blocklist = buildPraiseBlocklist(slowResponse);
    expect(blocklist).toEqual([
      { topic: "server response speed", checkId: "tech-response-time", observedValue: "1351ms" },
    ]);
    expect(buildPraiseBlocklist(slowResponse.filter((c) => c.id === "tech-status"))).toEqual([]);
    const payload = JSON.parse(
      buildGeminiUserPrompt({ domain: "example.com", overallScore: 82, categories, checks: slowResponse })
    );
    expect(payload.doNotPraise).toEqual([
      { topic: "server response speed", checkId: "tech-response-time", observedValue: "1351ms" },
    ]);
  });

  it("system prompt carries the anti-contradiction hard guardrail", () => {
    expect(GEMINI_SYSTEM_PROMPT).toContain("doNotPraise");
    expect(GEMINI_SYSTEM_PROMPT).toContain("MUST NEVER praise");
  });
});
