// VACANCIES: anyone can list open jobs; only HR can create, edit or close them.
import { z } from "zod";
import { query, pool } from "../db/pool.js";
import { recordAudit } from "../services/auditService.js";

// Shape the frontend already uses (camelCase, createdAt as YYYY-MM-DD)
const toApiJob = (r) => ({
  id: r.id, title: r.title, department: r.department, location: r.location,
  type: r.type, description: r.description, createdAt: r.created_at.toISOString().slice(0, 10),
});

export const jobSchema = z.object({
  title: z.string().trim().min(2).max(120),
  department: z.string().trim().max(80).default("General"),
  location: z.string().trim().max(80).default("Colombo, Sri Lanka"),
  type: z.enum(["Full-time", "Part-time", "Contract", "Internship"]).default("Full-time"),
  description: z.string().trim().max(5000).default(""),
});

export async function listJobs(req, res) {
  const { rows } = await query("SELECT * FROM jobs WHERE status = 'open' ORDER BY created_at, id");
  res.json(rows.map(toApiJob));
}

export async function createJob(req, res) {
  const j = req.body;
  // Readable id from the title, plus 4 digits so two "Software Engineer" jobs don't clash
  const id = `${j.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO jobs (id, title, department, location, type, description, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, j.title, j.department || "General", j.location, j.type, j.description, req.user.id]
    );
    // Every new job starts with a simple 2-criterion draft rubric that HR then edits
    const r = await client.query(
      "INSERT INTO rubrics (job_id, version, is_published, created_by) VALUES ($1,'v1.0',FALSE,$2) RETURNING id",
      [id, req.user.id]
    );
    await client.query(
      `INSERT INTO rubric_criteria (rubric_id, name, max_points, position)
       VALUES ($1,'Core Role Competencies',50,0), ($1,'Problem Solving & Communication',50,1)`,
      [r.rows[0].id]
    );
    await client.query("COMMIT");
    await recordAudit({ actorId: req.user.id, action: "job.created", entityType: "job", entityId: id });
    res.status(201).json(toApiJob(rows[0]));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateJob(req, res) {
  const j = req.body;
  const { rows } = await query(
    `UPDATE jobs SET title=$2, department=$3, location=$4, type=$5, description=$6
     WHERE id=$1 RETURNING *`,
    [req.params.id, j.title, j.department || "General", j.location, j.type, j.description]
  );
  if (!rows[0]) return res.status(404).json({ error: "Job not found" });
  await recordAudit({ actorId: req.user.id, action: "job.updated", entityType: "job", entityId: req.params.id });
  res.json(toApiJob(rows[0]));
}

// "Delete" closes the job instead of erasing it: applications and audit history must stay intact.
export async function closeJob(req, res) {
  const { rowCount } = await query("UPDATE jobs SET status='closed' WHERE id=$1", [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: "Job not found" });
  await recordAudit({ actorId: req.user.id, action: "job.closed", entityType: "job", entityId: req.params.id });
  res.status(204).end();
}
