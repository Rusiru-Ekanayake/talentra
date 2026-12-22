// A structured AI response must contain exactly one result per rubric criterion.
export function hasExactCriteria(criteria, results) {
  const ids = new Set(results.map(c => c.criterionId));
  return results.length === criteria.length && ids.size === results.length && criteria.every(c => ids.has(c.id));
}
