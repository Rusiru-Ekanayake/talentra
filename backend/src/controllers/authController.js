// Sign-in logic: checks username + password against the bcrypt hash in PostgreSQL,
// then returns a signed JWT token the browser sends with every later request.
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { query } from "../db/pool.js";
import { config } from "../config/env.js";
import { recordAudit } from "../services/auditService.js";

// Labels the frontend already shows next to the user's name
const ROLE_LABELS = {
  candidate: "Candidate", hr: "HR / Recruiter", interviewer: "Interviewer",
  hiring_manager: "Hiring Manager", management: "Management", admin: "Admin",
};

// Turns a database row into the user object the React app expects
export function toPublicUser(row) {
  const initials = row.full_name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return { id: row.id, username: row.username, fullName: row.full_name, role: row.role, roleLabel: ROLE_LABELS[row.role], initials };
}

const loginSchema = z.object({
  username: z.string().trim().min(1).max(50),
  password: z.string().min(1).max(200),
});

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Username and password are required" });
  const { username, password } = parsed.data;

  const { rows } = await query("SELECT * FROM users WHERE username = $1 AND is_active", [username.toLowerCase()]);
  const user = rows[0];
  // Same message whether the username or the password is wrong, so attackers can't discover usernames
  const ok = user && user.role !== "candidate" && (await bcrypt.compare(password, user.password_hash));
  if (!ok) {
    await recordAudit({ action: "auth.login_failed", entityType: "user", entityId: username });
    return res.status(401).json({ error: "Invalid username or password." });
  }

  const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, config.jwtSecret, { expiresIn: "8h" });
  await recordAudit({ actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id });
  res.json({ token, user: toPublicUser(user) });
}

// Lets the frontend restore the signed-in user after a page refresh
export async function me(req, res) {
  const { rows } = await query("SELECT * FROM users WHERE id = $1 AND is_active", [req.user.id]);
  if (!rows[0]) return res.status(401).json({ error: "Account not found" });
  res.json({ user: toPublicUser(rows[0]) });
}
