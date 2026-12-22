// BLIND SCREENING: removes personal identifiers BEFORE any AI or reviewer sees the CV.
// Done with deterministic rules (regular expressions), not the AI, because:
//   * rules behave the same every time and can be unit-tested,
//   * an LLM might "forget" to remove something or invent text.
// Limitation (say this in the viva): rules can miss unusual formats, so it reduces
// exposure of identifiers; it does not guarantee bias is eliminated.

// Run FIRST, before name removal, so "ayesha.f@gmail.com" is removed as a whole email
const CONTACT_RULES = [
  ["email",   /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,                                   "[EMAIL]"],
  ["url",     /\b(?:https?:\/\/|www\.)\S+/gi,                                                "[LINK]"],
  ["url",     /\b[\w-]+\.(?:com|net|org|io|dev|lk|me)\/\S*/gi,                               "[LINK]"],  // linkedin.com/in/...
];

const RULES = [
  // [label, pattern, replacement]
  ["dob",     /\b(?:d\.?o\.?b\.?|date of birth|born(?: on)?)\s*[:\-]?\s*(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4})/gi, "[DOB]"],
  ["age",     /\b(?:age[d]?\s*[:\-]?\s*\d{2}|\d{2}\s*(?:years|yrs)\s*old)\b/gi,             "[AGE]"],
  ["gender",  /\b(?:gender|sex)\s*[:\-]\s*\w+/gi,                                             "[GENDER]"],
  ["personal", /\b(?:marital status|civil status|nationality|religion)\s*[:\-]\s*\w+/gi,     "[PERSONAL]"],
  ["nic",     /\b(?:\d{9}[vVxX]|\d{12})\b/g,                                                  "[ID]"],   // Sri Lankan NIC
  // Phone: only if it has 9+ digits, so date ranges like "2019 - 2023" are kept
  ["phone",   /\+?\(?\d[\d\s\-().]{7,}\d/g, (m) => (m.replace(/\D/g, "").length >= 9 ? "[PHONE]" : null)],
  ["institution", /\b(?:[Uu]niversity|[Cc]ollege|[Ii]nstitute|[Cc]ampus|[Aa]cademy|[Ss]chool)\s+of\s+[A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*)*/g, "[INSTITUTION]"],
  ["institution", /\b(?:[A-Z][\w&.-]*\s+){1,4}(?:University|College|Institute|Campus|Academy)\b/g, "[INSTITUTION]"],
  ["pronoun", /\b(?:he|him|his|she|her|hers|mr|mrs|ms|miss)\b\.?/gi,                          "[PRONOUN]"],
];

// knownNames: the candidate's real name parts from the users table (we know who uploaded it)
export function anonymiseCv(rawText, knownNames = []) {
  let text = String(rawText || "");
  const removed = {};

  const applyRules = (rules) => {
    for (const [label, pattern, replacement] of rules) {
      text = text.replace(pattern, (match) => {
        // replacement may be a function that returns null meaning "this match is fine, keep it"
        const out = typeof replacement === "function" ? replacement(match) : replacement;
        if (out === null) return match;
        removed[label] = (removed[label] || 0) + 1;
        return out;
      });
    }
  };

  // 1. Contact details first (emails often contain the name)
  applyRules(CONTACT_RULES);

  // 2. Remove the candidate's own name wherever it appears (most reliable rule)
  for (const part of knownNames.filter((n) => n && n.length > 1)) {
    const re = new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    text = text.replace(re, () => { removed.name = (removed.name || 0) + 1; return "[CANDIDATE]"; });
  }
  // 3. Every other identifier rule; the counts are shown to HR for transparency
  applyRules(RULES);
  return { text, removed };
}

// Final safety check: if an email or phone number survived, we refuse to continue.
export function containsDirectIdentifiers(text) {
  const phoneLike = (text.match(/\+?\d[\d\s\-().]{7,}\d/g) || []).some((m) => m.replace(/\D/g, "").length >= 9);
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text) || phoneLike;
}
