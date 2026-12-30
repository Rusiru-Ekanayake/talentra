import { pool } from "../db/pool.js";
import { securityDecisionBlock } from "./securityReview.js";
import { ensureSharedInterviewRubric } from "./interviewRubrics.js";
import { sendStageNotification } from "./notificationService.js";

// A human HR action transfers an already-screened candidate to an interviewer.
// The pinned CV rubric defines both screening and independent interview marks.
export async function shortlistAndHandoff(appCode,actorId,reason) {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const reject=async(status,error)=>{await client.query("ROLLBACK");return {status,error}};
    const {rows:[app]}=await client.query("SELECT * FROM applications WHERE app_code=$1 FOR UPDATE",[appCode]);
    if(!app)return await reject(404,"Application not found");
    if(!["applied","screened","shortlisted","interview"].includes(app.status))return await reject(409,"This application cannot be sent to interview.");
    const {rows:[existing]}=await client.query("SELECT id,status,interviewer_id FROM interviews WHERE application_id=$1 AND status IN ('scheduled','completed') LIMIT 1",[app.id]);
    if(existing)return await reject(409,"This candidate has already been sent to an interviewer.");
    const {rows:[screening]}=await client.query("SELECT rubric_id FROM screenings WHERE application_id=$1 AND total_max>0 ORDER BY created_at DESC,id DESC LIMIT 1",[app.id]);
    if(!screening)return await reject(409,"Screen the CV and review its score before shortlisting.");
    const hold=await securityDecisionBlock(client,app.id,"interview");
    if(hold)return await reject(409,hold);
    const alreadyShortlisted=["shortlisted","interview"].includes(app.status);
    const {rows:[job]}=await client.query("SELECT id,title FROM jobs WHERE id=$1 FOR UPDATE",[app.job_id]);
    const {rows:[interviewer]}=await client.query(`SELECT u.id FROM users u WHERE u.role='interviewer' AND u.is_active AND ($1::int IS NULL OR u.id=$1)
      ORDER BY (SELECT COUNT(*) FROM interviews i WHERE i.interviewer_id=u.id AND i.status='scheduled'),u.id LIMIT 1`,[existing?.interviewer_id??null]);
    if(!interviewer)return await reject(409,"No active interviewer is available.");
    const rubric=await ensureSharedInterviewRubric(client,job.id,screening.rubric_id);
    if(!rubric)return await reject(409,"The screening rubric is unavailable. Ask HR to review the application.");
    const {rows:[interview]}=await client.query(`INSERT INTO interviews(application_id,interviewer_id,rubric_id,interview_rubric_id)
        VALUES($1,$2,$3,$4) RETURNING id`,[app.id,interviewer.id,screening.rubric_id,rubric.id]);
    await client.query("UPDATE applications SET status='interview',status_updated_at=NOW() WHERE id=$1",[app.id]);
    if(!alreadyShortlisted) await client.query("INSERT INTO decisions(application_id,decision,reason,decided_by) VALUES($1,'shortlist',$2,$3)",[app.id,reason||"Shortlisted for interview",actorId]);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [actorId,alreadyShortlisted?"application.interviewer_assigned":"application.shortlisted_for_interview","application",app.app_code,{interviewId:interview.id,interviewerId:interviewer.id,cvRubricId:screening.rubric_id,assessmentRubricId:rubric.id}]);
    await sendStageNotification(app,"interview",client);
    await client.query("COMMIT");
    return {success:true};
  }catch(err){await client.query("ROLLBACK");throw err}finally{client.release()}
}
