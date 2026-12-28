// AI SCREENING PIPELINE - the whole "CV -> score" journey in one readable function.
//
//  1. Anonymise the CV with deterministic rules        (ai/anonymiser.js)
//  2. Safety check: refuse if email/phone survived     (ai/anonymiser.js)
//  3. Flag possible prompt injection                   (ai/injectionGuard.js)
//  4. Ask Qwen for evidence quotes + 0-4 ratings        (ai/ollamaClient.js + ai/prompts.js)
//  5. Validate Qwen's JSON with zod; fall back to keywords if invalid/offline
//  6. Verify every quote really exists in the CV       (ai/evidenceVerifier.js)
//  7. Calculate marks with backend code                (scoringEngine.js)
//  8. Save everything + audit log                      (PostgreSQL)
// The result NEVER changes the candidate's status: a human decides that.
// (Screening only stores scores + evidence; the status stays exactly as HR left it.)
import { z } from "zod";
import { pool } from "../db/pool.js";
import { anonymiseCv, containsDirectIdentifiers } from "./ai/anonymiser.js";
import { recordSecurityDetection } from "./securityReview.js";
import { chatJson, MODEL_LABEL } from "./ai/ollamaClient.js";
import { SYSTEM_PROMPT, RESPONSE_SCHEMA, PROMPT_VERSION, buildUserPrompt } from "./ai/prompts.js";
import { keywordEvidence } from "./ai/keywordFallback.js";
import { verifyEvidence } from "./ai/evidenceVerifier.js";
import { scoreRubric } from "./scoringEngine.js";
import { recordAudit } from "./auditService.js";
import { hasExactCriteria } from "./ai/criterionValidation.js";

// What we accept back from the model. Anything else is treated as a failed AI call.
const aiOutputSchema = z.object({
  summary: z.string(),
  skills: z.array(z.string()),
  criteria: z.array(z.object({
    criterionId: z.coerce.number().int(),
    rating: z.coerce.number().int().min(0).max(4),
    evidenceQuote: z.string(),
  })),
});

async function getEvidence({ jobTitle, criteria, anonymisedCv }) {
  try {
    const raw = await chatJson(
      [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: buildUserPrompt({ jobTitle, criteria, anonymisedCv }) }],
      RESPONSE_SCHEMA
    );
    const parsed = aiOutputSchema.parse(raw);
    // Every rubric criterion must be answered exactly once, otherwise the output is incomplete
    if (!hasExactCriteria(criteria, parsed.criteria)) throw new Error("AI returned missing, duplicate or extra criteria");
    return { evidence: parsed, engine: MODEL_LABEL, aiError: null };
  } catch (err) {
    console.error("[AI Screening] Qwen failed:", err.message);

    return {
        evidence: keywordEvidence({ criteria, anonymisedCv }),
        engine: "Keyword fallback",
        aiError: err.message
    };
}
}

export async function screenApplication({ application, rubric, jobTitle, candidateName, actorId }) {
  // Persist a suspicious-input case before AI inference (even if the scan later fails).
  const suspicious = await recordSecurityDetection(application, candidateName, actorId);
  // Steps 1-2: blind the CV, then make sure nothing obvious leaked through
  const { text: anonymisedCv, removed } = anonymiseCv(application.cv_text, (candidateName || "").split(/\s+/));
  if (containsDirectIdentifiers(anonymisedCv)) {
    const e = new Error("Anonymisation check failed: contact details remain in the CV. Screening stopped.");
    e.status = 422; e.expose = true; throw e;
  }

  // Step 3: prompt-injection flags (checked on the ORIGINAL text, where hidden text would be)
  const flags = [];
  if (suspicious) flags.push("possible_prompt_injection");

  // Steps 4-5: AI evidence (or fallback)
  const { evidence, engine, aiError } = await getEvidence({ jobTitle, criteria: rubric.criteria, anonymisedCv });
  if (aiError) flags.push("ai_fallback_used");

  // Steps 6-7: verify quotes, then compute marks with deterministic code
  const perCriterion = rubric.criteria.map((c) => {
    const ai = evidence.criteria.find((x) => x.criterionId === c.id) || { rating: 0, evidenceQuote: "" };
    const evidenceStatus = ai.rating === 0 ? "not_found" : verifyEvidence(ai.evidenceQuote, anonymisedCv);
    return { criterionId: c.id, maxPoints: c.maxPoints, rating: ai.rating, evidenceQuote: ai.evidenceQuote, evidenceStatus };
  });
  if (perCriterion.some((c) => c.evidenceStatus === "needs_review")) flags.push("evidence_needs_review");
  const score = scoreRubric(perCriterion);

  // Only keep skills that genuinely appear in the CV text (no invented skills)
  const skills = evidence.skills.filter(
  (s) => anonymisedCv.toLowerCase().includes(s.toLowerCase())
);

  // Step 8: save in one transaction
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [s] } = await client.query(
      `INSERT INTO screenings (application_id, rubric_id, engine, anonymised_text, summary, skills, total_awarded, total_max, flags, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [application.id, rubric.rubricId, engine, anonymisedCv, evidence.summary, JSON.stringify(skills),
       score.totalAwarded, score.totalMax, JSON.stringify(flags), actorId]
    );
    for (const r of score.rows) {
      await client.query(
        `INSERT INTO screening_criteria (screening_id, criterion_id, evidence_status, evidence_quote, rating, awarded, max_points)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [s.id, r.criterionId, r.evidenceStatus, r.evidenceQuote, r.rating, r.awarded, r.maxPoints]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  await recordAudit({ actorId, action: "screening.completed", entityType: "application", entityId: application.app_code,
    details: { engine, promptVersion: PROMPT_VERSION, rubricVersion: rubric.version, score: score.totalAwarded,
      max: score.totalMax, flags, removedIdentifiers: removed, aiError } });
}
