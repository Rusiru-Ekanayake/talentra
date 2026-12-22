// Fills an empty database with demo data. Safe to run on every start:
// if any user already exists it does nothing, so real data is never overwritten.
import bcrypt from "bcryptjs";
import { pool } from "./pool.js";
import { DEMO_PASSWORD, USERS, JOBS, RUBRICS, APPLICATIONS } from "./seedData.js";

export async function seedIfEmpty() {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM users");
  if (rows[0].n > 0) return false;

  const client = await pool.connect();
  try {
    await client.query("BEGIN"); // all-or-nothing: a half-seeded database is worse than none
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const userIds = {};
    for (const u of USERS) {
      const r = await client.query(
        "INSERT INTO users (username, full_name, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id",
        [u.username, u.fullName, hash, u.role]
      );
      userIds[u.username] = r.rows[0].id;
    }
    for (const j of JOBS) {
      await client.query(
        "INSERT INTO jobs (id, title, department, type, description, created_at, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [j.id, j.title, j.department, j.type, j.description, j.createdAt, userIds["pavani.j"]]
      );
    }
    for (const [jobId, criteria] of Object.entries(RUBRICS)) {
      const r = await client.query(
        "INSERT INTO rubrics (job_id, version, created_by) VALUES ($1,'v1.0',$2) RETURNING id",
        [jobId, userIds["pavani.j"]]
      );
      for (const [i, [name, maxPoints]] of criteria.entries()) {
        await client.query(
          "INSERT INTO rubric_criteria (rubric_id, name, max_points, position) VALUES ($1,$2,$3,$4)",
          [r.rows[0].id, name, maxPoints, i]
        );
      }
    }
    for (const [n, username, jobId, status, date, cvText] of APPLICATIONS) {
      const num = String(n).padStart(3, "0");
      await client.query(
        `INSERT INTO applications (app_code, candidate_code, candidate_user_id, job_id, cv_file_name, cv_text, status, applied_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [`APP-${num}`, `CAND-2026-${num}`, username ? userIds[username] : null, jobId, `CAND-2026-${num}_CV.pdf`, cvText, status, date]
      );
    }
    await client.query("COMMIT");
    console.log("Seeded demo data");
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
