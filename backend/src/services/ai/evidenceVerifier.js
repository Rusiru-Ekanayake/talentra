// EVIDENCE VERIFIER: checks that the quote the AI gave us REALLY exists in the CV.
// This catches "hallucinated" evidence: if the AI invents a sentence, it gets flagged.

const normalise = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim();

export function verifyEvidence(quote, cvText) {
  const q = normalise(quote);
  if (!q) return "not_found";                        // the AI found nothing for this criterion
  const cv = normalise(cvText);
  if (cv.includes(q)) return "verified";             // exact quote found in the CV

  // Allow small differences (the model often trims words): 80% of quote words must be in the CV
  const words = q.split(" ").filter((w) => w.length > 2);
  const cvWords = new Set(cv.split(" "));
  const hits = words.filter((w) => cvWords.has(w)).length;
  return words.length > 0 && hits / words.length >= 0.8 ? "verified" : "needs_review";
}
