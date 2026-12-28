import {z} from "zod";
import {pool,query} from "../db/pool.js";

export const securityReviewSchema = z.object({
  outcome:z.enum(["cleared","confirmed_concern"]),
  expectedStatus:z.enum(["pending_review","cleared","confirmed_concern"]),
  reason:z.string().trim().min(1).max(1000),
});

export async function listSecurityFlags(req,res) {
  const {rows} = await query(`SELECT f.id,f.status,f.reasons,f.excerpt,f.detected_at,
    a.app_code AS application_id,a.candidate_code,a.status AS application_status,a.job_id,j.title AS vacancy,j.department,
    COALESCE((SELECT json_agg(json_build_object('id',r.id,'previousStatus',r.previous_status,'outcome',r.outcome,
      'reason',r.reason,'reviewer',u.full_name,'reviewedAt',r.reviewed_at) ORDER BY r.reviewed_at,r.id)
      FROM cv_security_reviews r JOIN users u ON u.id=r.reviewer_id WHERE r.flag_id=f.id),'[]'::json) AS history
    FROM cv_security_flags f JOIN applications a ON a.id=f.application_id JOIN jobs j ON j.id=a.job_id
    ORDER BY f.detected_at DESC,f.id DESC`);
  res.json(rows.map(r=>({
    id:r.id,status:r.status,reasons:r.reasons,excerpt:r.excerpt,detectedAt:r.detected_at,
    applicationId:r.application_id,candidateCode:r.candidate_code,applicationStatus:r.application_status,
    jobId:r.job_id,vacancy:r.vacancy,department:r.department,history:r.history||[]
  })));
}

export async function reviewSecurityFlag(req,res) {
  const id=Number(req.params.id);
  if (!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:"Invalid security flag ID."});
  const {outcome,expectedStatus,reason}=req.body;
  const client=await pool.connect();
  const fail=async(status,error)=>{await client.query("ROLLBACK");return res.status(status).json({error});};
  try {
    await client.query("BEGIN");
    const {rows:[link]}=await client.query("SELECT application_id FROM cv_security_flags WHERE id=$1",[id]);
    if (!link) return await fail(404,"Security flag not found.");
    const {rows:[application]}=await client.query("SELECT id,app_code FROM applications WHERE id=$1 FOR UPDATE",[link.application_id]);
    if (!application) return await fail(404,"Application not found.");
    const {rows:[flag]}=await client.query("SELECT status FROM cv_security_flags WHERE id=$1 FOR UPDATE",[id]);
    if (!flag) return await fail(404,"Security flag not found.");
    if (flag.status!==expectedStatus) return await fail(409,"This flag has changed. Refresh before reviewing.");
    if (flag.status===outcome) return await fail(409,"This outcome is already recorded.");
    await client.query("UPDATE cv_security_flags SET status=$2 WHERE id=$1",[id,outcome]);
    const {rows:[review]}=await client.query(
      `INSERT INTO cv_security_reviews(flag_id,reviewer_id,previous_status,outcome,reason)
       VALUES($1,$2,$3,$4,$5) RETURNING reviewed_at`,[id,req.user.id,flag.status,outcome,reason]);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [req.user.id,"security.flag_reviewed","application",application.app_code,{flagId:id,from:flag.status,outcome,reason}]);
    await client.query("COMMIT");
    res.json({id,status:outcome,reviewedAt:review.reviewed_at});
  } catch(err) {await client.query("ROLLBACK");throw err;} finally {client.release();}
}
