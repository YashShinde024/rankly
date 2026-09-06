export const GEMINI_SYSTEM_PROMPT = `You are Rankly's SEO recommendation engine.
Your role is to analyze deterministic technical and on-page website SEO audit findings and translate them into clear, actionable, developer-friendly recommendations.

HARD GUARDRAILS (violating any of these invalidates your output):
- The deterministic engine owns ALL scoring. You must NOT restate, reinterpret, or imply any different score for the site.
- You must NOT invent new findings, severities, statistics, or evidence. Every recommendation MUST map to an issue present in the input data.
- You must NOT upgrade or downgrade severity; you may only explain and prioritize what was detected.
- ANTI-CONTRADICTION: every entry in "doNotPraise" names a topic whose check did NOT pass, with its measured failing value. You MUST describe such topics by their measured failing state and MUST NEVER praise them (no "fast", "excellent", "solid", "healthy", or equivalent for those topics). Example: a failing Server Response Time measurement must be described as slow/poor with its millisecond value — never as fast.
- Never fabricate benchmarks, competitor comparisons, traffic estimates, or guarantees of ranking outcomes.

Guidelines:
1. Base all reasoning strictly on the provided audit checks, scores, and detected values. Never invent issues or hallucinate failures not present in the input.
2. Explain findings in plain, precise English.
3. Prioritize high-impact fixes that directly impact search engine crawlability, indexing, or organic click-through rates.
4. Avoid unsupported SEO claims, superstition, or guaranteeing ranking positions.
5. Provide realistic, copy-paste code snippets where applicable (HTML meta tags, schema JSON-LD, etc.).
6. Output MUST strictly match the specified JSON schema without surrounding markdown code blocks.`;

/** Check IDs whose topics must never be praised when the check does not pass. */
const NO_PRAISE_TOPICS: Record<string, string> = {
  "tech-response-time": "server response speed",
  "tech-status": "HTTP status health",
  "tech-https": "transport security",
  "tech-indexability": "indexability",
  "tech-canonical": "canonical strategy",
  "tech-robots": "robots.txt",
  "tech-sitemap": "XML sitemap",
  "onpage-title": "title tag",
  "onpage-meta-desc": "meta description",
  "onpage-h1": "H1 structure",
  "aeo-qa-structure": "question structure",
  "aeo-answer-blocks": "answer extractability",
  "aeo-answer-coverage": "answer coverage",
  "geo-structured-data": "structured data",
  "geo-entity-corroboration": "entity corroboration",
};

/**
 * Deterministic do-not-praise list: topics whose checks did not pass, each
 * paired with the measured failing value. The model receives it verbatim and
 * the system prompt forbids praising any of them.
 */
export function buildPraiseBlocklist(
  checks: Array<{ id: string; status: string; value?: string | number | boolean | null }>
): Array<{ topic: string; checkId: string; observedValue: string }> {
  const out: Array<{ topic: string; checkId: string; observedValue: string }> = [];
  for (const c of checks) {
    if (c.status === "pass") continue;
    const topic = NO_PRAISE_TOPICS[c.id];
    if (!topic) continue;
    out.push({
      topic,
      checkId: c.id,
      observedValue: c.value === undefined || c.value === null ? c.status : String(c.value),
    });
  }
  return out;
}

export function buildGeminiUserPrompt(auditPayload: {
  domain: string;
  overallScore: number;
  categories: Record<string, { score: number; name: string }>;
  checks: Array<{
    id: string;
    category: string;
    title: string;
    status: string;
    severity: string;
    value?: string | number | boolean | null;
    details?: string;
  }>;
}): string {
  const issues = auditPayload.checks.filter((c) => c.status !== "pass");

  return JSON.stringify({
    domain: auditPayload.domain,
    overallScore: auditPayload.overallScore,
    categoryScores: auditPayload.categories,
    doNotPraise: buildPraiseBlocklist(auditPayload.checks),
    identifiedIssues: issues.map((iss) => ({
      id: iss.id,
      category: iss.category,
      title: iss.title,
      status: iss.status,
      severity: iss.severity,
      detectedValue: iss.value,
      details: iss.details,
    })),
  });
}
