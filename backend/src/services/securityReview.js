import {createHash} from "node:crypto";
import {pool} from "../db/pool.js";
import {detectPromptInjection} from "./ai/injectionGuard.js";
import {anonymiseCv, containsDirectIdentifiers} from "./ai/anonymiser.js";

// Store just the detected phrases, never the entire raw CV or candidate contact details.
export function detectionRecord(cvText, candidateName = "", legacy = false) {
  const detection = detectPromptInjection(cvText);
  if (!detection.suspicious && !legacy) return null;
  const names = String(candidateName || "").split(/\s+/);
  const excerpt = detection.matches.map(m => anonymiseCv(m.excerpt, names).text)
    .filter(text => !containsDirectIdentifiers(text)).join("\n");
  return {
    fingerprint: createHash("sha256").update(String(cvText || "")).digest("hex"),
    reasons: detection.matches.length ? detection.matches.map(m => m.reason) : ["Prompt injection was flagged by an earlier screening."],
    excerpt,
  };
}

// Called with an application lock, or during the startup migration transaction.
export async function insertDetection(client, application, record, actorId = null, detectedAt = null) {
  if (!record) return null;
  const {rows:[flag]} = await client.query(
    `INSERT INTO cv_security_flags(application_id,cv_fingerprint,reasons,excerpt,detected_at)
     VALUES($1,$2,$3::jsonb,$4,COALESCE($5::timestamptz,NOW()))
     ON CONFLICT(application_id,cv_fingerprint) DO NOTHING RETURNING id`,
    [application.id,record.fingerprint,JSON.stringify(record.reasons),record.excerpt,detectedAt]
  );
  if (flag) await client.query(
    "INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
    [actorId,"security.flag_detected","application",application.app_code,{flagId:flag.id,reasons:record.reasons,legacy:!!detectedAt}]
  );
  return flag || null;
}

export async function recordSecurityDetection(application, candidateName, actorId) {
  const record = detectionRecord(application.cv_text, candidateName);
  if (!record) return false;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM applications WHERE id=$1 FOR UPDATE",[application.id]);
    await insertDetection(client,application,record,actorId);
    await client.query("COMMIT");
    return true;
  } catch(err) {await client.query("ROLLBACK");throw err;} finally {client.release();}
}

// Backfill existing screening flags, preserving their first recorded detection date.
export async function backfillSecurityFlags(client) {
  const {rows} = await client.query(`SELECT DISTINCT ON (a.id) a.id,a.app_code,a.cv_text,
     COALESCE(a.candidate_name,u.full_name,'') AS candidate_name,s.created_at,s.created_by
     FROM applications a JOIN screenings s ON s.application_id=a.id
     LEFT JOIN users u ON u.id=a.candidate_user_id
     WHERE s.flags ? 'possible_prompt_injection'
     ORDER BY a.id,s.created_at,s.id`);
  for (const row of rows) {
    await insertDetection(client,row,detectionRecord(row.cv_text,row.candidate_name,true),row.created_by,row.created_at);
  }
}

// All transitions use this check inside the same application-row transaction.
// A confirmed concern remains a progression hold until cleared; a human may reject with a reason.
export async function securityDecisionBlock(client, applicationId, target) {
  const {rows} = await client.query(
    "SELECT status FROM cv_security_flags WHERE application_id=$1 AND status<>'cleared'",[applicationId]
  );
  if (rows.some(r=>r.status==="pending_review")) return "Resolve pending security flags in Security Review first.";
  if (target !== "rejected" && rows.some(r=>r.status==="confirmed_concern"))
    return "A confirmed security concern blocks progression until HR clears it.";
  return null;
}
