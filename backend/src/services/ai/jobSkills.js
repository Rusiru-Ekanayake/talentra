// Ground suggestions in the saved job description, not the title or general knowledge.
const normalise = text => String(text || "").normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
const wordChar = char => !!char && /[\p{L}\p{N}_]/u.test(char);

function containsPhrase(description, phrase) {
  const source = normalise(description);
  const needle = normalise(phrase);
  if (!needle) return false;
  let index = source.indexOf(needle);
  while (index !== -1) {
    const end = index + needle.length;
    if ((!wordChar(needle[0]) || !wordChar(source[index - 1])) &&
        (!wordChar(needle[needle.length - 1]) || !wordChar(source[end]))) return true;
    index = source.indexOf(needle, index + 1);
  }
  return false;
}

// A clearly preferred requirement must not become a must-have merely because
// it appears under the Requirements heading. Ambiguous/mixed lines remain for HR review.
function explicitlyPreferred(description, skill) {
  const lines = description.split(/\r?\n/).filter(line => containsPhrase(line, skill));
  return lines.length > 0 && lines.every(line =>
    /\b(preferred|desirable|optional|bonus|nice[- ]to[- ]have)\b/i.test(line) &&
    !/\b(required|mandatory|must[- ]have|must)\b/i.test(line));
}

export function groundJobSkills(result, description) {
  const essential = [], desirable = [], seen = new Set();
  let omitted = 0;
  // Keep a valid classification once. Explicitly desirable entries take precedence.
  for (const [items, target] of [[result.desirable, desirable], [result.essential, essential]]) {
    for (const item of items) {
      const key = normalise(item);
      if (!containsPhrase(description, item)) { omitted++; continue; }
      if (seen.has(key)) continue;
      seen.add(key);
      (target === essential && explicitlyPreferred(description, item) ? desirable : target).push(item.trim());
    }
  }
  return {essential, desirable, omitted};
}
