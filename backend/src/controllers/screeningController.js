// HTTP layer for AI screening. HR clicks "Run AI Screen" / "Scan All CVs" -> these handlers.
import { z } from "zod";
import { query } from "../db/pool.js";
import { screenApplication } from "../services/screeningService.js";
import { getActiveRubricsMap } from "./rubricController.js";
import { findApplicationByCode, getStaffApplication } from "./applicationController.js";
import { recordAudit } from "../services/auditService.js";
import { ollamaStatus } from "../services/ai/ollamaClient.js";
import { runScreeningBatch } from "../services/batchScreening.js";

async function loadRubricFor(jobId) {
  const rubric = (await getActiveRubricsMap())[jobId];
  if (!rubric || !rubric.isPublishedToAi || rubric.criteria.length === 0) {
    const e = new Error("Publish a rubric for this job before running AI screening");
    e.status = 409; e.expose = true; throw e;
  }
  if (rubric.criteria.reduce((sum,c) => sum+c.maxPoints,0) !== 100) {
    const e = new Error("Rebalance and publish the CV screening rubric so it totals exactly 100 marks");
    e.status = 409; e.expose = true; throw e;
  }
  return rubric;
}

async function candidateNameFor(app) {
  if (app.candidate_name) return app.candidate_name;
  if (!app.candidate_user_id) return "";
  const { rows } = await query("SELECT full_name FROM users WHERE id=$1", [app.candidate_user_id]);
  return rows[0]?.full_name || "";
}

// POST /api/applications/:id/screen
export async function screenOne(req, res) {
  const app = await findApplicationByCode(req.params.id);
  if (!app) return res.status(404).json({ error: "Application not found" });
  const rubric = await loadRubricFor(app.job_id);
  await screenApplication({ application: app, rubric, jobTitle: rubric.jobTitle, candidateName: await candidateNameFor(app), actorId: req.user.id });
  res.json(await getStaffApplication(app.app_code));
}

// POST /api/jobs/:jobId/screen-all  (one at a time: a 4B model on a laptop can't do many in parallel)
export async function screenAllForJob(req, res) {
  const rubric = await loadRubricFor(req.params.jobId);
  const { rows } = await query("SELECT * FROM applications WHERE job_id=$1 AND status <> 'rejected' ORDER BY id", [req.params.jobId]);
  const outcome = await runScreeningBatch(rows, async (app) => {
    await screenApplication({ application: app, rubric, jobTitle: rubric.jobTitle, candidateName: await candidateNameFor(app), actorId: req.user.id });
    return getStaffApplication(app.app_code);
  });
  res.json(outcome);
}

// PATCH /api/applications/:id/criteria/:criterionId  - HR corrects one mark (human in the loop)
export const overrideSchema = z.object({
  points: z.coerce.number().int().min(0).nullable(), // null removes the override
  reason: z.string().trim().min(3).max(500),
});

export async function overrideCriterion(req, res) {
  const app = await findApplicationByCode(req.params.id);
  if (!app) return res.status(404).json({ error: "Application not found" });
  const { rows } = await query(
    `SELECT sc.* FROM screening_criteria sc
       JOIN screenings s ON s.id = sc.screening_id
      WHERE s.application_id=$1 AND sc.criterion_id=$2
      ORDER BY s.created_at DESC LIMIT 1`, [app.id, req.params.criterionId]
  );
  const row = rows[0];
  if (!row) return res.status(404).json({ error: "No screening result for this criterion" });
  if (req.body.points !== null && req.body.points > row.max_points) {
    return res.status(400).json({ error: `Maximum for this criterion is ${row.max_points}` });
  }
  await query("UPDATE screening_criteria SET hr_override=$2 WHERE id=$1", [row.id, req.body.points]);
  // Keep the stored total in sync with the human-corrected marks
  await query(
    `UPDATE screenings SET total_awarded = (SELECT SUM(COALESCE(hr_override, awarded)) FROM screening_criteria WHERE screening_id=$1) WHERE id=$1`,
    [row.screening_id]
  );
  await recordAudit({ actorId: req.user.id, action: "screening.mark_overridden", entityType: "application", entityId: app.app_code,
    details: { criterionId: row.criterion_id, aiAwarded: row.awarded, newPoints: req.body.points, reason: req.body.reason } });
  res.json(await getStaffApplication(app.app_code));
}

// GET /api/ai/status
export async function aiStatus(req, res) {
  res.json(await ollamaStatus());
}
