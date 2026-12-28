// APPLICATIONS: candidates apply; HR and Hiring Managers review; only HUMANS change status.
import { z } from "zod";
import { pool, query } from "../db/pool.js";
import { recordAudit } from "../services/auditService.js";
import { shortlistAndHandoff } from "../services/interviewHandoff.js";
import { securityDecisionBlock } from "../services/securityReview.js";
import { sendStageNotification } from "../services/notificationService.js";
import { anonymiseCv, containsDirectIdentifiers } from "../services/ai/anonymiser.js";

// ---------- Shaping data for the frontend ----------
const fmtDate = (d) => d?.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

// Staff view: blind (no name, no username). Includes the latest AI screening if one exists.
function safeBlindText(text) {
  const cleaned = anonymiseCv(text || "").text;
  return containsDirectIdentifiers(cleaned) ? "" : cleaned;
}

export function toStaffApplication(row, screening, notes, metadata = {}) {
  return {
    id: row.app_code,
    candidateCode: row.candidate_code,
    jobId: row.job_id,
    jobTitle: metadata.job_title || null,
    department: metadata.department || null,
    assignedInterviewer: metadata.interviewer_name || null,
    interviewStatus: metadata.interview_status || null,
    questionsApproved: Boolean(metadata.questions_approved),
    scorecardSubmitted: Boolean(metadata.scorecard_submitted),
    securityFlags: metadata.security_flags || [],
    latestDecision: metadata.latest_decision || null,
    cvFileName: `${row.candidate_code}_CV.pdf`,      // blind file name, never the uploaded name
    // Never send extracted raw CV text on the blind staff route.
    anonymisedCvText: safeBlindText(screening?.anonymised_text),
    hasOriginalCv: Boolean(row.cv_file_path),
    status: row.status,
    hasInterview: Boolean(row.has_interview),
    statusUpdatedAt: fmtDate(row.status_updated_at),
    hiredAt: row.status === "hired" ? row.status_updated_at?.toISOString() || null : null,
    appliedDate: row.applied_at.toISOString().slice(0, 10),
    hrNotes: notes.map((n) => ({ id: n.id, author: n.username, text: n.text, timestamp: n.created_at.toLocaleString("en-GB") })),
    ...(screening && {
      aiScore: screening.total_awarded,
      aiMaxScore: screening.total_max,
      aiSummary: screening.summary,
      aiSkills: screening.skills,
      aiFlags: screening.flags,
      aiEngine: screening.engine,
      aiRubricVersion: screening.version,
      anonymisedBy: screening.engine,
      aiBreakdown: screening.criteria,
    }),
  };
}

// Candidate view: only their own application and its stage. No AI scores, no HR notes.
const toCandidateApplication = (row, updates = []) => ({
  id: row.app_code, candidateCode: row.candidate_code, candidateUsername: row.username,
  jobId: row.job_id, cvFileName: row.cv_file_name, status: row.status,
  appliedDate: row.applied_at.toISOString().slice(0, 10),
  updates,
});

// Latest screening per application, with its per-criterion evidence rows
async function loadLatestScreenings(appIds) {
  if (appIds.length === 0) return {};
  const { rows } = await query(
    `SELECT DISTINCT ON (s.application_id) s.*, r.version,
            (SELECT json_agg(json_build_object(
                'criterionId', sc.criterion_id, 'criterionName', c.name,
                'awarded', COALESCE(sc.hr_override, sc.awarded), 'aiAwarded', sc.awarded,
                'maxPoints', sc.max_points, 'rating', sc.rating,
                'evidenceStatus', sc.evidence_status, 'evidence', sc.evidence_quote,
                'hrOverride', sc.hr_override) ORDER BY c.position)
               FROM screening_criteria sc JOIN rubric_criteria c ON c.id = sc.criterion_id
              WHERE sc.screening_id = s.id) AS criteria
       FROM screenings s JOIN rubrics r ON r.id = s.rubric_id
      WHERE s.application_id = ANY($1)
      ORDER BY s.application_id, s.created_at DESC, s.id DESC`,
    [appIds]
  );
  return Object.fromEntries(rows.map((r) => [r.application_id, r]));
}

async function loadNotes(appIds) {
  if (appIds.length === 0) return {};
  const { rows } = await query(
    `SELECT n.*, u.username FROM hr_notes n JOIN users u ON u.id = n.author_id
      WHERE n.application_id = ANY($1) ORDER BY n.created_at`, [appIds]
  );
  const map = {};
  for (const n of rows) (map[n.application_id] ??= []).push(n);
  return map;
}

async function loadPipelineMetadata(appIds) {
  if (!appIds.length) return {};
  const {rows}=await query(`SELECT a.id AS application_id,j.title AS job_title,j.department,
    i.interviewer_name,i.interview_status,i.questions_approved,i.scorecard_submitted,
    COALESCE((SELECT json_agg(json_build_object('id',f.id,'status',f.status) ORDER BY f.id)
      FROM cv_security_flags f WHERE f.application_id=a.id),'[]'::json) AS security_flags,
    (SELECT json_build_object('type',d.decision,'reason',d.reason,'decidedAt',d.decided_at,'decidedBy',u.full_name)
      FROM decisions d JOIN users u ON u.id=d.decided_by WHERE d.application_id=a.id
      ORDER BY d.decided_at DESC,d.id DESC LIMIT 1) AS latest_decision
    FROM applications a JOIN jobs j ON j.id=a.job_id
    LEFT JOIN LATERAL (
      SELECT u.full_name AS interviewer_name,v.status AS interview_status,
        EXISTS(SELECT 1 FROM interview_candidate_questions q WHERE q.interview_id=v.id) AS questions_approved,
        EXISTS(SELECT 1 FROM scorecards sc WHERE sc.interview_id=v.id) AS scorecard_submitted
      FROM interviews v JOIN users u ON u.id=v.interviewer_id
      WHERE v.application_id=a.id AND v.status IN ('scheduled','completed')
      ORDER BY v.created_at DESC,v.id DESC LIMIT 1
    ) i ON TRUE WHERE a.id=ANY($1)`,[appIds]);
  return Object.fromEntries(rows.map(r=>[r.application_id,r]));
}

// ---------- GET /api/applications ----------
export async function listApplications(req, res) {
  const { role, id: userId } = req.user;

  if (role === "candidate") {
    const { rows } = await query(
      `SELECT a.*, u.username FROM applications a JOIN users u ON u.id = a.candidate_user_id
        WHERE a.candidate_user_id = $1 ORDER BY a.applied_at DESC`, [userId]
    );
    const ids = rows.map(r => r.id);
    const updates = ids.length ? (await query("SELECT application_id, message, sent_at FROM notifications WHERE application_id = ANY($1) ORDER BY sent_at DESC", [ids])).rows : [];
    return res.json(rows.map(r => toCandidateApplication(r, updates.filter(u => u.application_id === r.id).map(u => ({ message: u.message, date: u.sent_at.toISOString() })))));
  }

  if (["management", "admin"].includes(role)) {
    const { rows } = await query("SELECT app_code, job_id, status, applied_at FROM applications ORDER BY applied_at DESC");
    return res.json(rows.map(r => ({ id:r.app_code, jobId:r.job_id, status:r.status, appliedDate:r.applied_at.toISOString().slice(0,10) })));
  }
  // Interviewers only see candidates they are assigned to interview (ownership rule)
  const { rows } = role === "interviewer"
    ? await query(
        `SELECT DISTINCT a.* FROM applications a JOIN interviews i ON i.application_id = a.id
          WHERE i.interviewer_id = $1 ORDER BY a.applied_at DESC`, [userId])
    : await query("SELECT a.*, EXISTS(SELECT 1 FROM interviews i WHERE i.application_id=a.id AND i.status IN ('scheduled','completed')) AS has_interview FROM applications a ORDER BY applied_at DESC");

  const ids = rows.map((r) => r.id);
  const [screenings, notes, metadata] = await Promise.all([loadLatestScreenings(ids), loadNotes(ids), loadPipelineMetadata(ids)]);
  res.json(rows.map((r) => {
    const meta=metadata[r.id]||{};
    return toStaffApplication(r, screenings[r.id], role === "interviewer" ? [] : notes[r.id] || [],
      role==="interviewer"?{...meta,latest_decision:null}:meta);
  }));
}

// Used by other controllers: find the DB row for "APP-001"
export async function findApplicationByCode(appCode) {
  const { rows } = await query("SELECT a.*, EXISTS(SELECT 1 FROM interviews i WHERE i.application_id=a.id AND i.status IN ('scheduled','completed')) AS has_interview FROM applications a WHERE app_code = $1", [appCode]);
  return rows[0];
}

export async function getStaffApplication(appCode) {
  const row = await findApplicationByCode(appCode);
  if (!row) return null;
  const [screenings, notes, metadata] = await Promise.all([loadLatestScreenings([row.id]), loadNotes([row.id]), loadPipelineMetadata([row.id])]);
  return toStaffApplication(row, screenings[row.id], notes[row.id] || [], metadata[row.id]);
}

// ---------- POST /api/applications (candidate applies) ----------
// cvText comes either from the JSON body or from the uploaded PDF (req.cvUpload, set by upload middleware)
export const applySchema = z.object({
  jobId: z.string().trim().min(1).max(60),
  cvText: z.string().max(30000).optional().default(""),
});

export async function createApplication(req, res) {
  const jobId = req.body.jobId;
  if (!req.cvUpload || req.cvUpload.text.trim().length < 30) {
    return res.status(400).json({ error: "Please attach a readable text-based PDF." });
  }
  // CV text = text extracted from the PDF + optional highlights the candidate typed
  const cvText = [req.cvUpload?.text, req.body.cvText].filter(Boolean).join("\n\n").trim();
  if (cvText.trim().length < 30) {
    return res.status(400).json({ error: "We could not read enough text from your CV. Please upload a text-based PDF." });
  }

  const job = await query("SELECT id FROM jobs WHERE id=$1 AND status='open'", [jobId]);
  if (!job.rows[0]) return res.status(404).json({ error: "This vacancy is not open" });

  const dup = await query("SELECT 1 FROM applications WHERE job_id=$1 AND candidate_user_id=$2", [jobId, req.user.id]);
  if (dup.rows[0]) return res.status(409).json({ error: "You have already applied for this job" });

  // Reserve the next id first so APP-009 and CAND-2026-009 always match and never collide
  const { rows: [{ id }] } = await pool.query("SELECT nextval('applications_id_seq')::int AS id");
  const num = String(id).padStart(3, "0");
  const year = new Date().getFullYear();
  const { rows } = await query(
    `INSERT INTO applications (id, app_code, candidate_code, candidate_user_id, job_id, cv_file_name, cv_file_path, cv_text)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [id, `APP-${num}`, `CAND-${year}-${num}`, req.user.id, jobId,
     req.cvUpload?.originalName || "cv.txt", req.cvUpload?.path || null, cvText]
  );
  req.cvPersisted = true;
  await recordAudit({ actorId: req.user.id, action: "application.created", entityType: "application", entityId: rows[0].app_code });
  res.status(201).json({ ...toCandidateApplication({ ...rows[0], username: req.user.username }) });
}

// ---------- PATCH /api/applications/:id/status (human decision) ----------
// Allowed moves through the pipeline. Anything else is refused, e.g. "applied" -> "hired".
const TRANSITIONS = {
  applied: ["screened","rejected"],
  screened: ["rejected"],
  shortlisted: [], // legacy records can only use the interviewer assignment handoff
  interview: ["offer","rejected"], // legacy completed interview only
  decision_pending: ["offer","rejected"],
  offer: ["hired","rejected"],
  hired: [],
  rejected: [],
};
const DECISION_FOR = { rejected:"reject", offer:"offer", hired:"hire" };

export const statusSchema = z.object({
  status: z.enum(Object.keys(TRANSITIONS)),
  reason: z.string().trim().max(1000).optional().default(""),
});

export async function updateStatus(req,res) {
  const {status,reason}=req.body;
  if(req.user.role==="hr" && ["interview","shortlisted"].includes(status)){
    const result=await shortlistAndHandoff(req.params.id,req.user.id,reason);
    if(!result.success)return res.status(result.status).json({error:result.error});
    return res.json(await getStaffApplication(req.params.id));
  }
  const app=await findApplicationByCode(req.params.id);
  if(!app)return res.status(404).json({error:"Application not found"});
  if(app.status==="rejected"&&status==="applied")return res.status(403).json({error:"A rejected recruitment decision cannot be reopened by HR."});
  if(!TRANSITIONS[app.status].includes(status))return res.status(409).json({error:`Cannot move a candidate from "${app.status}" to "${status}"`});
  if(req.user.role==="hr" && status==="rejected" && !reason.trim())
    return res.status(400).json({error:"Enter a reason for rejecting the application."});
  if(req.user.role==="hr" && app.status==="shortlisted" && app.has_interview)
    return res.status(403).json({error:"The hiring manager handles decisions after interview assignment."});
  const finalStage=["interview","decision_pending","offer"].includes(app.status);
  if((finalStage||["offer","hired"].includes(status))&&req.user.role!=="hiring_manager")
    return res.status(403).json({error:"Only the hiring manager can make the final decision after interview."});
  if(req.user.role==="hiring_manager"){
    if(!finalStage)return res.status(403).json({error:"HR handles applications before the interview."});
    if(!reason.trim())return res.status(400).json({error:"Enter a reason for the final decision."});
    const {rows:[completed]}=await query(`SELECT i.id FROM interviews i JOIN scorecards s ON s.interview_id=i.id
      WHERE i.application_id=$1 AND i.status='completed' LIMIT 1`,[app.id]);
    if(!completed)return res.status(409).json({error:"The interviewer must submit a completed scorecard first."});
  }
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize recruitment decisions against security detection and review.
    await client.query("SELECT id FROM applications WHERE id=$1 FOR UPDATE",[app.id]);
    const hold=await securityDecisionBlock(client,app.id,status);
    if(hold){await client.query("ROLLBACK");return res.status(409).json({error:hold});}
    if(req.user.role==="hr" && ["screened","rejected"].includes(status)){
      const {rows:[screening]}=await client.query("SELECT id FROM screenings WHERE application_id=$1 AND total_max>0 LIMIT 1",[app.id]);
      if(!screening){await client.query("ROLLBACK");return res.status(409).json({error:"Screen the CV before recording a recruitment decision."});}
    }
    const {rowCount}=await client.query("UPDATE applications SET status=$2,status_updated_at=NOW() WHERE id=$1 AND status=$3",[app.id,status,app.status]);
    if(!rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"Status has changed. Refresh the application."})}
    if(DECISION_FOR[status])await client.query("INSERT INTO decisions(application_id,decision,reason,decided_by) VALUES($1,$2,$3,$4)",[app.id,DECISION_FOR[status],reason,req.user.id]);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [req.user.id,"application.status_changed","application",app.app_code,{from:app.status,to:status,reason}]);
    await sendStageNotification(app,status,client);
    await client.query("COMMIT");
  }catch(err){await client.query("ROLLBACK");throw err}finally{client.release()}
  res.json(await getStaffApplication(app.app_code));
}

// ---------- POST /api/applications/:id/notes ----------
export const noteSchema = z.object({ text: z.string().trim().min(1).max(2000) });

export async function addNote(req, res) {
  const app = await findApplicationByCode(req.params.id);
  if (!app) return res.status(404).json({ error: "Application not found" });
  await query("INSERT INTO hr_notes (application_id, author_id, text) VALUES ($1,$2,$3)", [app.id, req.user.id, req.body.text]);
  await recordAudit({ actorId: req.user.id, action: "application.note_added", entityType: "application", entityId: app.app_code });
  res.status(201).json(await getStaffApplication(app.app_code));
}

// ---------- GET /api/applications/:id/cv (original, NOT anonymised) ----------
// Only HR / Hiring Manager, and every view is written to the audit log.
export async function downloadOriginalCv(req, res) {
  const app = await findApplicationByCode(req.params.id);
  if (!app?.cv_file_path) return res.status(404).json({ error: "No original CV file for this application" });
  await recordAudit({ actorId: req.user.id, action: "application.original_cv_viewed", entityType: "application", entityId: app.app_code });
  res.sendFile(app.cv_file_path, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${app.candidate_code}_CV.pdf"` } });
}
