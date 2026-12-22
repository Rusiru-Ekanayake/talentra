// DETERMINISTIC SCORING ENGINE - the backend, not the AI, calculates every mark.
// Input per criterion: the AI's strength rating (0-4) and the evidence status we verified.
// Same input -> same output, every time. Unit tested in test/scoringEngine.test.js.
//
// Rating scale given to the AI (and shown to HR):
//   0 = no evidence, 1 = mentioned only, 2 = some practical use,
//   3 = solid repeated experience, 4 = strong / advanced / leading others
export const RATING_SCALE = 4;

export function pointsForCriterion({ rating, evidenceStatus, maxPoints }) {
  // Rule: unsupported marks are never awarded. If the quoted evidence could not be found
  // in the CV ("not_found") or still needs a human to check it ("needs_review"), award 0
  // until HR verifies it and enters an override.
  if (evidenceStatus !== "verified") return 0;
  const safeRating = Math.max(0, Math.min(RATING_SCALE, Math.round(Number(rating) || 0)));
  return Math.round((safeRating / RATING_SCALE) * maxPoints);
}

// criteria: [{ maxPoints, rating, evidenceStatus, hrOverride? }]
export function scoreRubric(criteria) {
  const rows = criteria.map((c) => ({ ...c, awarded: pointsForCriterion(c) }));
  // An HR override (a human correction) replaces the computed mark for that criterion
  const totalAwarded = rows.reduce((sum, r) => sum + (r.hrOverride ?? r.awarded), 0);
  const totalMax = rows.reduce((sum, r) => sum + r.maxPoints, 0);
  return { rows, totalAwarded, totalMax, percentage: totalMax ? Math.round((totalAwarded / totalMax) * 100) : 0 };
}
