// A verified quote must actually occur in the anonymised CV.
// Normalize only case, Unicode text and whitespace (PDF text often wraps lines).
const normalise = text => String(text || "").normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();

export function verifyEvidence(quote, cvText) {
  const q = normalise(quote);
  if (!q) return "not_found";
  return normalise(cvText).includes(q) ? "verified" : "needs_review";
}
