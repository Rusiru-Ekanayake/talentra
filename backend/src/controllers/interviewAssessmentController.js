import { pool } from "../db/pool.js";
import { assessmentSchema,assessmentDigest,validateAssessment,validQuestionMapping } from "../services/interviewAssessment.js";
import { loadInterviewCv } from "../services/interviewCvContext.js";
import { summariseAssessment } from "../services/interviewFeedback.js";
import { feedbackRelevance,summaryNeedsRelevanceRefresh,auditRelevanceChanges,dismissContextualConcern } from "../services/feedbackRelevance.js";
import { securityDecisionBlock } from "../services/securityReview.js";
import { sendStageNotification } from "../services/notificationService.js";
export const scorecardSchema=assessmentSchema;
const fail=(res,status,error)=>res.status(status).json({error});

// One application/interview lock for every write. Security review uses the same
// application lock; rubric publication locks pending interviews.
async function context(client,id,userId,body,complete) {
  const {rows:[interview]}=await client.query(`SELECT i.*,a.status AS application_status,
    COALESCE(a.candidate_name,(SELECT full_name FROM users WHERE id=a.candidate_user_id),'') AS candidate_name
    FROM interviews i JOIN applications a ON a.id=i.application_id
    WHERE i.id=$1 AND i.interviewer_id=$2 FOR UPDATE OF a,i`,[id,userId]);
  if(!interview||interview.interviewer_id!==userId)return {status:403,error:"Interview is not assigned to you."};
  if(interview.status!=="scheduled"||interview.application_status!=="interview")return {status:409,error:"This interview is closed or no longer eligible for assessment."};
  const hold=await securityDecisionBlock(client,interview.application_id,"interview");
  if(hold)return {status:409,error:hold};
  const {rows:[submitted]}=await client.query("SELECT id FROM scorecards WHERE interview_id=$1 LIMIT 1",[id]);
  if(submitted)return {status:409,error:"A scorecard has already been submitted."};
  const {rows:[pack]}=await client.query("SELECT * FROM interview_candidate_questions WHERE interview_id=$1",[id]);
  const {rows:criteria}=await client.query(`SELECT id,name,description,max_points AS "maxPoints",source_cv_criterion_id AS "sourceCriterionId" FROM interview_rubric_criteria WHERE rubric_id=$1 ORDER BY position,id`,[interview.interview_rubric_id]);
  if(!validQuestionMapping(pack,interview.interview_rubric_id,criteria))return {status:409,error:"Approve interview questions covering every skill in the assigned rubric first."};
  if(body.rubricId!==interview.interview_rubric_id||body.questionRevision!==pack.revision)return {status:409,error:"The rubric or approved questions changed. Refresh and review the assessment."};
  const {rows:[draft]}=await client.query("SELECT * FROM interview_assessment_drafts WHERE interview_id=$1",[id]);
  if(body.draftRevision!==(draft?.revision??0))return {status:409,error:"This draft has changed. Refresh before saving or submitting."};
  const cv=await loadInterviewCv(client,{...interview,screening_id:pack.screening_id});
  if(!cv||!cv.skills.length||!(cv.max>0))return {status:409,error:"A valid CV screening is required."};
  const checked=validateAssessment(body,pack,criteria,{complete});
  if(checked.error)return {status:400,error:checked.error};
  const digest=assessmentDigest(checked.payload,body.rubricId,body.questionRevision);
  // A relevance decision is tied to the original approved rubric and question
  // context. Changing that context requires a new review.
  const priorRelevance=draft?.feedback_relevance;
  const previous=priorRelevance&&(draft.rubric_id!==body.rubricId||draft.question_revision!==body.questionRevision)?{...priorRelevance,dismissals:[]}:priorRelevance;
  return {interview,pack,criteria,cv,draft,digest,relevance:feedbackRelevance(checked.payload,digest,previous),...checked};
}
async function transaction(req,res,complete,work) {
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1)return fail(res,400,"Invalid interview ID.");
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const result=await context(client,id,req.user.id,req.body,complete);
    if(result.error){await client.query("ROLLBACK");return fail(res,result.status,result.error);}
    const outcome=await work(client,id,result);
    if(outcome?.error){await client.query("ROLLBACK");return fail(res,outcome.status,outcome.error);}
    await client.query("COMMIT");
    return res.status(outcome.status??200).json(outcome.data);
  }catch(err){await client.query("ROLLBACK");throw err;}finally{client.release();}
}
// A draft saved before the feedback check existed may already contain flagged
// notes. Retain those original observations if they are revised on first save.
function previousRelevance(draft,current) {
  if(draft?.feedback_relevance)return draft.feedback_relevance;
  const previous=draft?.payload?feedbackRelevance(draft.payload):null;
  return previous?.flags?.length&&JSON.stringify(previous.flags)!==JSON.stringify(current.flags)?previous:null;
}
async function persistDraft(client,id,userId,result,summary,summaryError=null) {
  const revision=(result.draft?.revision??0)+1;
  const {rows:[draft]}=await client.query(`INSERT INTO interview_assessment_drafts(interview_id,rubric_id,question_revision,revision,payload,ai_summary,saved_by,summary_error,feedback_relevance)
    VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9::jsonb)
    ON CONFLICT(interview_id) DO UPDATE SET rubric_id=EXCLUDED.rubric_id,question_revision=EXCLUDED.question_revision,
      revision=EXCLUDED.revision,payload=EXCLUDED.payload,ai_summary=EXCLUDED.ai_summary,summary_error=EXCLUDED.summary_error,feedback_relevance=EXCLUDED.feedback_relevance,saved_by=EXCLUDED.saved_by,saved_at=NOW()
    RETURNING *`,[id,result.interview.interview_rubric_id,result.pack.revision,revision,JSON.stringify(result.payload),summary?JSON.stringify(summary):null,userId,summaryError,JSON.stringify(result.relevance)]);
  await auditRelevanceChanges(client,id,userId,previousRelevance(result.draft,result.relevance),result.relevance);
  return draft;
}
export async function saveAssessmentDraft(req,res) {
  return transaction(req,res,false,async(client,id,result)=>{
    const previous=result.draft?.ai_summary||null;
    const previousError=result.draft?.summary_error&&assessmentDigest(result.draft.payload,result.draft.rubric_id,result.draft.question_revision)===result.digest?result.draft.summary_error:null;
    const draft=await persistDraft(client,id,req.user.id,result,previous,previousError);
    return {data:{draft,summaryOutdated:!!previous&&(previous.digest!==result.digest||summaryNeedsRelevanceRefresh(previous,result.relevance))}};
  });
}

// Corrections are a separate authorised action, never client-supplied flags.
export async function markFeedbackRelevant(req,res){
  return transaction(req,res,false,async(client,id,result)=>{
    const correction=req.body.relevanceDismissal;
    const {draft,digest}=result;
    if(!draft||correction?.digest!==digest||
      assessmentDigest(draft.payload,draft.rubric_id,draft.question_revision)!==digest)
      return {status:409,error:"Save the current assessment and refresh before reviewing feedback."};
    const corrected=dismissContextualConcern(result.relevance,correction.sourceId,correction.reason,req.user.id);
    if(!corrected)return {status:409,error:"Only an active AI-only concern can be marked relevant. Revise the observation for a rule match."};
    const dismissal=corrected.dismissals.at(-1);
    result.relevance=feedbackRelevance(result.payload,digest,corrected);
    const previous=draft.ai_summary?{...draft.ai_summary,relevanceReviewChanged:true}:null;
    const saved=await persistDraft(client,id,req.user.id,result,previous,draft.summary_error);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [req.user.id,"interview.feedback_marked_relevant","interview",String(id),{digest,dismissal}]);
    return {data:{draft:saved,summaryOutdated:!!previous,message:"Feedback marked relevant. Regenerate the summary to include it."}};
  });
}

// Snapshot under lock before inference, then revalidate against the original
// draft revision/rubric/question revision before storing the result.
export async function generateAssessmentSummary(req,res) {
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1)return fail(res,400,"Invalid interview ID.");
  const client=await pool.connect();
  let snapshot;
  try{
    await client.query("BEGIN");
    snapshot=await context(client,id,req.user.id,req.body,true);
    await client.query("COMMIT");
  }catch(err){await client.query("ROLLBACK");throw err;}finally{client.release();}
  if(snapshot.error)return fail(res,snapshot.status,snapshot.error);
  const {summary,error:summaryError,relevance:generatedRelevance}=await summariseAssessment({...snapshot,candidateName:snapshot.interview.candidate_name});
  return transaction(req,res,true,async(client,id,result)=>{
    if(result.digest!==snapshot.digest)return {status:409,error:"Assessment changed during generation. Regenerate the summary."};
    // The validated draft revision and digest are unchanged. Preserve the
    // server-verified contextual findings, including when summary creation fails.
    result.relevance=generatedRelevance;
    // A failed retry must not erase a previously generated summary.
    const stored=summary?{...summary,digest:result.digest}:result.draft?.ai_summary||null;
    const draft=await persistDraft(client,id,req.user.id,result,stored,summaryError);
    return {data:{draft,available:!!summary,summaryError,message:summary?"AI summary generated from recorded observations.":"AI summary generation failed. Your original assessment is saved."}};
  });
}

export async function submitScorecard(req,res){
  return transaction(req,res,true,async(client,id,result)=>{
    const {interview,pack,cv,criteria,payload,ratings,draft,digest,relevance}=result;
    const review=req.body.relevanceReview;
    if(relevance.flags.length&&(!review?.reason?.trim()||review.digest!==digest))return {status:409,error:"Review the flagged feedback in Interview Review and record your rationale, or revise and save the original observations before submitting."};
    const submittedRelevance={...relevance,review:relevance.flags.length?{actorId:req.user.id,reviewedAt:new Date().toISOString(),reason:review.reason.trim()}:null};
    const savedSummary=draft?.ai_summary;
    if(savedSummary&&(savedSummary.digest!==digest||summaryNeedsRelevanceRefresh(savedSummary,relevance))&&!req.body.omitSummary)return {status:409,error:"AI summary is outdated. Regenerate it or explicitly submit without an AI summary."};
    const summary=!req.body.omitSummary&&savedSummary?.digest===digest?savedSummary:null;
    const {anonymisedCv,...cvSnapshot}=cv;
    await client.query(`INSERT INTO scorecards(interview_id,ratings,recommendation,comments,question_ratings,criterion_observations,
      structured_feedback,question_snapshot,cv_snapshot,ai_summary,submitted_by,assessment_rubric_id,question_revision,feedback_relevance)
      VALUES($1,$2::jsonb,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13,$14::jsonb)`,
      [id,JSON.stringify(ratings),payload.feedback.recommendation,payload.feedback.overall,JSON.stringify(payload.questionRatings),JSON.stringify(payload.criterionObservations),
        JSON.stringify(payload.feedback),JSON.stringify(pack.questions),JSON.stringify(cvSnapshot),summary?JSON.stringify(summary):null,req.user.id,interview.interview_rubric_id,pack.revision,JSON.stringify(submittedRelevance)]);
    await auditRelevanceChanges(client,id,req.user.id,previousRelevance(draft,relevance),relevance);
    if(relevance.flags.length)await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",[req.user.id,"interview.feedback_relevance_reviewed","interview",String(id),submittedRelevance]);
    await client.query("UPDATE interviews SET status='completed' WHERE id=$1",[id]);
    await client.query("UPDATE applications SET status='decision_pending',status_updated_at=NOW() WHERE id=$1",[interview.application_id]);
    await client.query("DELETE FROM interview_assessment_drafts WHERE interview_id=$1",[id]);
    await sendStageNotification({id:interview.application_id},"decision_pending",client);
    await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
      [req.user.id,"interview.scorecard_submitted","interview",String(id),{sentTo:"hiring_manager",rubricId:interview.interview_rubric_id,questionRevision:pack.revision,summaryAvailable:!!summary,total:result.total,maximum:result.maximum}]);
    return {status:201,data:{submitted:true,total:result.total,maximum:result.maximum}};
  });
}
