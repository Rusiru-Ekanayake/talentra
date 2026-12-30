// Caller holds the vacancy row lock. Each original HR rubric version gets
// exactly one immutable assessment projection with the original skill weights.
export async function ensureSharedInterviewRubric(client,jobId,sourceId) {
  const {rows:[existing]}=await client.query("SELECT id FROM interview_rubrics WHERE source_cv_rubric_id=$1 AND job_id=$2",[sourceId,jobId]);
  if(existing)return existing;
  const {rows:[source]}=await client.query("SELECT id,created_by FROM rubrics WHERE id=$1 AND job_id=$2",[sourceId,jobId]);
  if(!source)return null;
  const {rows:[rubric]}=await client.query(`INSERT INTO interview_rubrics(job_id,version,is_active,created_by,source_cv_rubric_id)
    SELECT $1::varchar(60),COALESCE(MAX(version),0)+1,FALSE,$2::int,$3::int FROM interview_rubrics WHERE job_id=$1::varchar(60) RETURNING id`,[jobId,source.created_by,source.id]);
  const result=await client.query(`INSERT INTO interview_rubric_criteria(rubric_id,name,description,max_points,position,source_cv_criterion_id)
    SELECT $1,name,description,max_points,position,id FROM rubric_criteria WHERE rubric_id=$2`,[rubric.id,source.id]);
  if(!result.rowCount)return null; // the caller rolls back the handoff
  return rubric;
}
