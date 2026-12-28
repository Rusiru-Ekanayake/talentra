import { pool } from "../db/pool.js";
import { rubricCriteriaSchema } from "./rubricController.js";
import { createInterviewRubric } from "../services/interviewRubrics.js";

export const interviewRubricSchema = rubricCriteriaSchema.refine(
  ({criteria}) => new Set(criteria.map(c=>c.name.toLowerCase())).size===criteria.length,
  "Criterion names must be unique"
);

export async function publishInterviewRubric(req,res) {
  if(req.user.role!=="interviewer")return res.status(403).json({error:"Only interviewers can publish interview rubrics."});
  const {jobId}=req.params;
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const {rows:[job]}=await client.query("SELECT id FROM jobs WHERE id=$1 FOR UPDATE",[jobId]);
    if(!job){await client.query("ROLLBACK");return res.status(404).json({error:"Vacancy not found"})}
    const {rows:[assigned]}=await client.query(`SELECT i.id FROM interviews i JOIN applications a ON a.id=i.application_id
      WHERE a.job_id=$1 AND i.interviewer_id=$2 AND i.status='scheduled' LIMIT 1`,[jobId,req.user.id]);
    if(!assigned){await client.query("ROLLBACK");return res.status(403).json({error:"You need a pending interview for this vacancy to edit its rubric."})}
    const {rows:[current]}=await client.query("SELECT id,version FROM interview_rubrics WHERE job_id=$1 AND is_active",[jobId]);
    await client.query("UPDATE interview_rubrics SET is_active=FALSE WHERE job_id=$1 AND is_active",[jobId]);
    const rubric=await createInterviewRubric(client,jobId,(current?.version||0)+1,req.user.id,req.body.criteria);
    // All pending interviewers use the same version. Completed scorecards retain their original criteria.
    await client.query(`UPDATE interviews i SET interview_rubric_id=$2 FROM applications a
      WHERE i.application_id=a.id AND a.job_id=$1 AND i.status='scheduled'`,[jobId,rubric.id]);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [req.user.id,"interview_rubric.published","job",jobId,{version:rubric.version}]);
    await client.query("COMMIT");
    res.json(rubric);
  }catch(err){await client.query("ROLLBACK");throw err}finally{client.release()}
}
