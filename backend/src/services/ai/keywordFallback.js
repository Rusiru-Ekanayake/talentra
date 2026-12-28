// FALLBACK when Qwen is offline or returns invalid output: a simple, transparent keyword matcher.
// It produces the SAME shape as the AI (rating + quote per criterion), so the rest of the
// pipeline (verification, scoring, storage) is identical. HR sees engine = "Keyword fallback".
const STOP = new Set(["and", "the", "for", "with", "core", "skills", "of", "&"]);

export function keywordEvidence({ criteria, anonymisedCv }) {
  const sentences = anonymisedCv.split(/(?<=[.!?\n])\s+/).filter(Boolean);
  return {
    summary: "Generated without the AI model (fallback). Please review the evidence manually.",
    skills: [],
    criteria: criteria.map((c) => {
      const description = /^(essential|desirable|must-have|nice-to-have)$/i.test(c.description || "") ? "" : c.description || "";
      const keywords = `${c.name} ${description}`.toLowerCase().split(/[^a-z0-9+#]+/)
        .filter((w) => w.length > 2 && !STOP.has(w));
      // Pick the CV sentence that mentions the most criterion keywords
      let best = { sentence: "", hits: 0 };
      for (const s of sentences) {
        const lower = s.toLowerCase();
        const hits = keywords.filter((k) => lower.includes(k)).length;
        if (hits > best.hits) best = { sentence: s.trim(), hits };
      }
      const ratio = keywords.length ? best.hits / keywords.length : 0;
      const rating = best.hits === 0 ? 0 : ratio >= 0.75 ? 3 : ratio >= 0.4 ? 2 : 1;
      return { criterionId: c.id, rating, evidenceQuote: best.sentence.slice(0, 240) };
    }),
  };
}
