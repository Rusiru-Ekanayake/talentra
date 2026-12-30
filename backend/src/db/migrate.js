// Creates the database tables on first start, so nobody has to run schema.sql by hand.
// Existing databases receive additive migrations on startup.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";
import { backfillSecurityFlags } from "../services/securityReview.js";

const INTERVIEW_WORKFLOW_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../database/interview_workflow.sql");
const SHARED_RUBRIC_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../database/shared_interview_rubric.sql");
const ASSESSMENT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../database/interview_assessment.sql");
const SECURITY_REVIEW_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../database/security_review.sql");
const SCHEMA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../database/schema.sql");

export async function createTablesIfMissing() {
  const { rows } = await pool.query("SELECT to_regclass('public.users') AS existing");
  if (rows[0].existing) {
    const client = await pool.connect();
    try { await client.query("BEGIN"); await ensureSprint1Tables(client); await client.query("COMMIT"); }
    catch (err) { await client.query("ROLLBACK"); throw err; } finally { client.release(); }
    return false;
  }

  const sql = await fs.readFile(SCHEMA_FILE, "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");      // all tables or none
    await client.query(sql);
    await ensureSprint1Tables(client);
    await client.query("COMMIT");
    console.log("Created database tables from database/schema.sql");
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function ensureSprint1Tables(client = pool) {
  await client.query("ALTER TABLE applications ADD COLUMN IF NOT EXISTS candidate_email VARCHAR(160)");
  await client.query("ALTER TABLE applications ADD COLUMN IF NOT EXISTS candidate_name VARCHAR(120)");
  await client.query("ALTER TABLE applications ADD COLUMN IF NOT EXISTS tracking_code_hash CHAR(64)");
  await client.query("CREATE UNIQUE INDEX IF NOT EXISTS unique_guest_email_per_job ON applications (job_id, lower(candidate_email)) WHERE candidate_email IS NOT NULL");
  await client.query("ALTER TABLE interviews ADD COLUMN IF NOT EXISTS rubric_id INTEGER REFERENCES rubrics(id)");
  await client.query(`CREATE TABLE IF NOT EXISTS interview_candidate_questions (
    interview_id INTEGER PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE,
    questions JSONB NOT NULL,
    approved_by INTEGER NOT NULL REFERENCES users(id),
    approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await client.query(await fs.readFile(INTERVIEW_WORKFLOW_FILE, "utf8"));
  await client.query(await fs.readFile(SECURITY_REVIEW_FILE, "utf8"));
  await client.query(await fs.readFile(ASSESSMENT_FILE, "utf8"));
  await client.query(await fs.readFile(SHARED_RUBRIC_FILE, "utf8"));
  await backfillSecurityFlags(client);
}
