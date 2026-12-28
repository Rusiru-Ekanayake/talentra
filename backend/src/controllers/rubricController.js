// RUBRICS: one active, versioned rubric per job.
// Saving criteria never edits the old version: it creates v1.1, v1.2 ... so past screenings
// can always show exactly which rubric produced their score.
import { z } from "zod";
import { pool, query } from "../db/pool.js";
import { recordAudit } from "../services/auditService.js";

// Loads every active rubric and returns { jobId: { jobTitle, version, criteria: [...] } }
// which is exactly the object shape the React pages already use.
export async function getActiveRubricsMap() {
  const { rows } = await query(
    `SELECT r.id AS rubric_id, r.job_id, r.version, r.is_published, r.created_at,
            j.title, j.department, c.id AS criterion_id, c.name, c.description, c.max_points
       FROM rubrics r
       JOIN jobs j ON j.id = r.job_id AND j.status = 'open'
       LEFT JOIN rubric_criteria c ON c.rubric_id = r.id
      WHERE r.is_active
      ORDER BY r.job_id, c.position`
  );
  const map = {};
  for (const row of rows) {
    map[row.job_id] ??= {
      rubricId: row.rubric_id, jobTitle: row.title, department: row.department, version: row.version,
      isPublishedToAi: row.is_published,
      publishedAt: row.is_published ? row.created_at.toISOString() : null,
      criteria: [],
    };
    if (row.criterion_id) {
      map[row.job_id].criteria.push({ id: row.criterion_id, name: row.name, description: row.description, maxPoints: row.max_points });
    }
  }
  return map;
}

export async function listRubrics(req, res) {
  res.json(await getActiveRubricsMap());
}

export const rubricCriteriaSchema = z.object({
  criteria: z.array(z.object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional().default(""),
    maxPoints: z.coerce.number().int().min(1).max(100),
  })).min(1).max(15),
});

export const rubricSchema = rubricCriteriaSchema.refine(
  ({criteria}) => criteria.reduce((sum,c) => sum+c.maxPoints,0) === 100,
  {message:"CV screening rubric must total exactly 100 points",path:["criteria"]}
);

// Called by the "Save Criteria to AI" button: publishes a NEW rubric version.
export async function publishRubric(req, res) {
  const { jobId } = req.params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      "SELECT id, version FROM rubrics WHERE job_id=$1 AND is_active FOR UPDATE", [jobId]
    );
    // v1.0 -> v1.1 -> v1.2 ...
    const [major, minor] = (current.rows[0]?.version || "v1.-1").slice(1).split(".").map(Number);
    const nextVersion = `v${major}.${minor + 1}`;

    await client.query("UPDATE rubrics SET is_active=FALSE WHERE job_id=$1", [jobId]);
    const r = await client.query(
      "INSERT INTO rubrics (job_id, version, is_published, created_by) VALUES ($1,$2,TRUE,$3) RETURNING id",
      [jobId, nextVersion, req.user.id]
    );
    for (const [i, c] of req.body.criteria.entries()) {
      await client.query(
        "INSERT INTO rubric_criteria (rubric_id, name, description, max_points, position) VALUES ($1,$2,$3,$4,$5)",
        [r.rows[0].id, c.name, c.description, c.maxPoints, i]
      );
    }
    await client.query("COMMIT");
    await recordAudit({ actorId: req.user.id, action: "rubric.published", entityType: "job", entityId: jobId,
      details: { version: nextVersion, criteria: req.body.criteria } });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23503") return res.status(404).json({ error: "Job not found" }); // foreign key failed
    throw err;
  } finally {
    client.release();
  }
  res.json((await getActiveRubricsMap())[jobId]);
}

// "Delete submitted rubric": keeps the criteria but stops AI screening against it.
export async function unpublishRubric(req, res) {
  const { rowCount } = await query(
    "UPDATE rubrics SET is_published=FALSE WHERE job_id=$1 AND is_active", [req.params.jobId]
  );
  if (!rowCount) return res.status(404).json({ error: "Rubric not found" });
  await recordAudit({ actorId: req.user.id, action: "rubric.unpublished", entityType: "job", entityId: req.params.jobId });
  res.json((await getActiveRubricsMap())[req.params.jobId]);
}
