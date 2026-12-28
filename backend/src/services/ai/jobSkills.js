import { allocateRubricPoints } from "../rubricWeights.js";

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
  const essential = [], desirable = [], seen = new Set(), weighted = [];
  let omitted = 0, defaultedWeights = 0;
  // Keep a valid classification once. Explicitly desirable entries take precedence.
  for (const [items, target] of [[result.desirable, desirable], [result.essential, essential]]) {
    for (const item of items) {
      const name = typeof item === "string" ? item.trim() : item.name.trim();
      const key = normalise(name);
      if (!containsPhrase(description, name)) { omitted++; continue; }
      if (seen.has(key)) continue;
      seen.add(key);
      const preferred = target === desirable || explicitlyPreferred(description, name);
      (preferred ? desirable : essential).push(name);
      let weight = typeof item === "string" ? NaN : Number(item.weight);
      if (!Number.isFinite(weight) || weight <= 0) {
        weight = preferred ? 1 : 2;
        defaultedWeights++;
      }
      weighted.push({name, description: preferred ? "Nice-to-have" : "Must-have", weight});
    }
  }
  const points = allocateRubricPoints(weighted.map(c => c.weight));
  const criteria = weighted.map((c,i) => ({name:c.name, description:c.description, maxPoints:points[i]}))
    .sort((a,b) => Number(a.description === "Nice-to-have") - Number(b.description === "Nice-to-have"));
  return {essential, desirable, omitted, criteria, defaultedWeights, totalPoints:points.reduce((sum,p)=>sum+p,0)};
}
