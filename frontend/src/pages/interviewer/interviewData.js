export const recommendationLabels={yes:"Recommend for Hire",reservations:"Recommend with Reservations",no:"Do Not Recommend",strong_yes:"Recommend for Hire",strong_no:"Do Not Recommend"};
export const kindLabel=kind=>kind==="gap"?"Gap assessment":kind==="experience"?"Claim verification · experience":"Claim verification";
export const percent=(score,max)=>Number.isFinite(score)&&max>0?Math.round(score/max*100):null;
export const scoreText=(score,max)=>percent(score,max)===null?"Not available":`${score}/${max} (${percent(score,max)}%)`;
export const eligible=i=>i.status==="scheduled"&&i.application_status==="interview"&&!i.security_blocked;
export const readiness=i=>i.scorecard||i.status==="completed"?"Completed Interviews":eligible(i)&&i.questions_mapped?"Ready for Interview":"Pending Preparation";
export const assessmentStatus=i=>i.scorecard?"Submitted":!eligible(i)||!i.questions_mapped?"Preparation Required":i.assessment_draft?.current?"Draft Assessment":"Ready for Assessment";
export const filterInterviews=(interviews,{search="",job="",status=""})=>interviews.filter(i=>
  (!search.trim()||i.candidate_code.toLowerCase().includes(search.trim().toLowerCase()))&&(!job||i.job_id===job)&&(!status||readiness(i)===status));
export const maximum=criteria=>criteria.reduce((sum,c)=>sum+Number(c.maxPoints),0);
export const canVerifyClaim=s=>s?.evidenceStatus==="verified"&&s.awarded!==0;
export const questionFocus=s=>!s?null:s.awarded===0||s.evidenceStatus!=="verified"?"Gap assessment":s.maxPoints>0&&s.awarded<s.maxPoints/2?"Fundamentals":s.maxPoints>0&&s.awarded<s.maxPoints?"Depth assessment":"Claim verification";
export const sharedRubricLabel=i=>i.shared_rubric?(i.cv_rubric_version||"HR-approved"):(i.rubric_version?`Legacy v${i.rubric_version}`:"Not available");
export function autoMapQuestions(questions,criteria){
  const sources=new Map(criteria.filter(c=>c.sourceCriterionId!=null).map(c=>[c.sourceCriterionId,c.id]));
  return sources.size?questions.map(q=>({...q,assessmentCriterionId:sources.get(q.criterionId)??null})):questions;
}
export function questionAllocation(questions,criteria){
  const result=autoMapQuestions(questions,criteria).map(q=>({...q,maxPoints:null}));
  let error="";
  for(const c of criteria){
    const items=result.filter(q=>q.assessmentCriterionId===c.id);
    if(items.length>c.maxPoints){error=`Too many questions for ${c.name}; each must have at least one mark.`;continue;}
    items.forEach((q,j)=>{q.maxPoints=Math.floor(c.maxPoints/items.length)+(j<c.maxPoints%items.length?1:0);});
  }
  return {questions:result,error,valid:!error&&!!criteria.length&&!!result.length&&result.every(q=>q.maxPoints>0)&&criteria.every(c=>result.some(q=>q.assessmentCriterionId===c.id))};
}
export function assessmentProgress(questions,ratings,criteria){
  const byId=new Map(ratings.map(r=>[r.questionId,r]));
  const totals=criteria.map(c=>({id:c.id,points:questions.filter(q=>q.assessmentCriterionId===c.id).reduce((sum,q)=>sum+(byId.get(q.questionId)?.points??0),0),max:c.maxPoints}));
  const completed=questions.filter(q=>byId.get(q.questionId)?.points!=null&&byId.get(q.questionId)?.notes?.trim()).length;
  return {totals,points:totals.reduce((n,c)=>n+c.points,0),max:maximum(criteria),completed,count:questions.length};
}
export function blankAssessment(i){
  return {questionRatings:i.questions.map(q=>({questionId:q.questionId,points:null,notes:""})),
    criterionObservations:i.criteria.map(c=>({criterionId:c.id,notes:""})),
    feedback:{strengths:"",improvements:"",technical:"",overall:"",recommendation:null}};
}
export function normalisedPayload(payload){
  return {questionRatings:payload.questionRatings.map(q=>({questionId:q.questionId,points:q.points,notes:q.notes.trim()})),
    criterionObservations:payload.criterionObservations.map(c=>({criterionId:c.criterionId,notes:c.notes.trim()})),
    feedback:Object.fromEntries(["strengths","improvements","technical","overall","recommendation"].map(k=>[k,k==="recommendation"?payload.feedback[k]:payload.feedback[k].trim()]))};
}
export const completeQuestionAssessment=(i,p)=>p.questionRatings.length===i.questions.length&&p.questionRatings.every(r=>{
  const q=i.questions.find(q=>q.questionId===r.questionId);
  return q&&Number.isInteger(r.points)&&r.points>=0&&r.points<=q.maxPoints&&r.notes.trim();
});
export const completeAssessment=(i,p)=>completeQuestionAssessment(i,p)&&!!p.feedback.recommendation&&["strengths","improvements","technical","overall"].every(k=>p.feedback[k].trim());

export const summaryErrorMessage=code=>({
  connection:"Could not connect to Ollama. Check that Ollama is running, then retry.",
  timeout:"Qwen did not respond in time. Retry when Ollama is ready.",
  ollama_http:"Ollama returned an error. Check the model and backend terminal, then retry.",
  invalid_response:"Qwen did not return usable observations. Please retry generation.",
  no_observations:"No anonymised, unflagged observations were available for the summary.",
  no_relevant_observations:"No unflagged observations remain for the AI summary. Review the flagged notes or submit the original assessment.",
  request_failed:"The summary request could not be completed. Check the API and retry."
}[code]||"AI summary could not be generated. Please retry.");
