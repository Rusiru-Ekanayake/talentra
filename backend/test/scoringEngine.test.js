// Run with: npm test   (uses Node's built-in test runner, no extra library needed)
import { test } from "node:test";
import assert from "node:assert/strict";
import { pointsForCriterion, scoreRubric } from "../src/services/scoringEngine.js";

test("verified evidence: rating 4 of 4 gives full marks", () => {
  assert.equal(pointsForCriterion({ rating: 4, evidenceStatus: "verified", maxPoints: 40 }), 40);
});

test("verified evidence: rating 3 of 4 on 40 points gives 30", () => {
  assert.equal(pointsForCriterion({ rating: 3, evidenceStatus: "verified", maxPoints: 40 }), 30);
});

test("unsupported evidence is never awarded marks", () => {
  assert.equal(pointsForCriterion({ rating: 4, evidenceStatus: "needs_review", maxPoints: 40 }), 0);
  assert.equal(pointsForCriterion({ rating: 4, evidenceStatus: "not_found", maxPoints: 40 }), 0);
});

test("out-of-range AI ratings are clamped, not trusted", () => {
  assert.equal(pointsForCriterion({ rating: 99, evidenceStatus: "verified", maxPoints: 20 }), 20);
  assert.equal(pointsForCriterion({ rating: -5, evidenceStatus: "verified", maxPoints: 20 }), 0);
});

test("rubric total adds criteria and respects HR overrides", () => {
  const result = scoreRubric([
    { maxPoints: 40, rating: 4, evidenceStatus: "verified" },                 // 40
    { maxPoints: 25, rating: 2, evidenceStatus: "verified" },                 // 13 (12.5 rounds up)
    { maxPoints: 20, rating: 3, evidenceStatus: "needs_review", hrOverride: 15 }, // HR verified -> 15
    { maxPoints: 15, rating: 0, evidenceStatus: "not_found" },                // 0
  ]);
  assert.equal(result.totalAwarded, 68);
  assert.equal(result.totalMax, 100);
  assert.equal(result.percentage, 68);
});
