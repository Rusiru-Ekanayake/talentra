// An old unsubmitted placeholder rubric is not a real job-specific rubric.
export function isStarterRubric(rubric) {
  return !!rubric && !rubric.isPublishedToAi && rubric.version === "v1.0" &&
    rubric.criteria?.length === 2 &&
    rubric.criteria.some(c => c.name === "Core Role Competencies" && c.maxPoints === 50) &&
    rubric.criteria.some(c => c.name === "Problem Solving & Communication" && c.maxPoints === 50);
}

export function skillCategory(description = "") {
  return /^(desirable|nice.to.have|preferred)\b/i.test(description) ? "Nice-to-have" : "Must-have";
}

export function suggestedCriteria(result, now = Date.now()) {
  const seen = new Set();
  return [
    ...result.essential.map(name => ({name, description: "Must-have", maxPoints: 10})),
    ...result.desirable.map(name => ({name, description: "Nice-to-have", maxPoints: 5})),
  ].filter(c => {
    const key = c.name.toLowerCase().trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((c,i) => ({...c, id:now+i}));
}
