import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { app } from "../src/app.js";
import { config } from "../src/config/env.js";
import { pool } from "../src/db/pool.js";
import { allocateQuestionMarks,assessmentSchema,assessmentDigest,validQuestionMapping,validateAssessment } from "../src/services/interviewAssessment.js";
import { feedbackRelevance,summaryNeedsRelevanceRefresh,RELEVANCE_VERSION } from "../src/services/feedbackRelevance.js";
import { verifyFeedbackExtracts,summariseAssessment } from "../src/services/interviewFeedback.js";
import { saveAssessmentDraft,submitScorecard,generateAssessmentSummary } from "../src/controllers/interviewAssessmentController.js";
const criteria=[{id:10,name:"Technical knowledge",maxPoints:31},{id:11,name:"Applied experience",maxPoints:69}];
const allocation=allocateQuestionMarks([{questionId:1,assessmentCriterionId:10,kind:"claim",question:"Explain SQL",relatedSkill:"SQL"},{questionId:2,assessmentCriterionId:10,kind:"gap",question:"Explain REST",relatedSkill:"REST"},{questionId:3,assessmentCriterionId:11,kind:"experience",question:"Describe your project",relatedSkill:"SQL"}],criteria);
const pack={revision:2,assessment_rubric_id:5,screening_id:9,questions:allocation.questions};
const body={rubricId:5,questionRevision:2,draftRevision:0,questionRatings:[{questionId:1,points:0,notes:"Could not explain SQL"},{questionId:2,points:12,notes:"Explained REST clearly"},{questionId:3,points:50,notes:"Described tested database project"}],criterionObservations:[{criterionId:10,notes:"Mixed answers"},{criterionId:11,notes:"Solid practical example"}],feedback:{strengths:"Practical examples",improvements:"SQL concepts",technical:"REST basics",overall:"Mixed performance",recommendation:"reservations"},omitSummary:false};
test("marks are deterministically allocated to exhaust the fixed shared rubric budgets",()=>{
  assert.deepEqual(allocation.questions.map(q=>q.maxPoints),[16,15,69]);
  assert.equal(allocation.valid,true);
  assert.equal(validQuestionMapping(pack,5,criteria),true);
  assert.equal(validQuestionMapping(pack,6,criteria),false);
  assert.equal(allocateQuestionMarks([{questionId:1,assessmentCriterionId:99}],criteria).error!==undefined,true);
  assert.equal(allocateQuestionMarks([{questionId:1,assessmentCriterionId:10}],criteria).valid,false);
});
test("zero is distinct from missing marks; server rejects out-of-range marks, duplicate IDs and incomplete assessments",()=>{
  assert.equal(validateAssessment(body,pack,criteria,{complete:true}).total,62);
  const missing=structuredClone(body);missing.questionRatings[0].points=null;
  assert.equal(validateAssessment(missing,pack,criteria).total,62);
  assert.ok(validateAssessment(missing,pack,criteria,{complete:true}).error);
  for(const points of [-1,17,1.5]){const invalid=structuredClone(body);invalid.questionRatings[0].points=points;assert.ok(validateAssessment(invalid,pack,criteria).error);}
  const duplicate=structuredClone(body);duplicate.questionRatings[1].questionId=1;assert.ok(validateAssessment(duplicate,pack,criteria).error);
  assert.equal(assessmentSchema.safeParse({...body,questionRatings:body.questionRatings.map(q=>({...q,points:""}))}).success,false);
});
test("summary digest remains stable after JSONB key ordering and changes when marks or notes change",()=>{
  const {payload}=validateAssessment(body,pack,criteria);
  const reordered={feedback:{...payload.feedback},criterionObservations:payload.criterionObservations,questionRatings:payload.questionRatings};
  assert.equal(assessmentDigest(payload,5,2),assessmentDigest(reordered,5,2));
  reordered.feedback.overall="Different note";assert.notEqual(assessmentDigest(payload,5,2),assessmentDigest(reordered,5,2));
});
test("feedback extracts retain good notes and ignore invalid claim findings or fabricated text",()=>{
  const sources=[{id:"question-1",text:"Could not explain SQL",context:{kind:"claim"}},{id:"question-2",text:"Explained REST clearly",context:{kind:"gap"}}];
  const output={overall:[{sourceId:"question-2",quote:"Explained REST"}],strengths:[{sourceId:"invented",quote:"Made up finding"}],weaknesses:[{sourceId:"question-1",quote:"Invented finding"}],claimVerification:[{sourceId:"question-1",quote:"Could not explain SQL"},{sourceId:"question-2",quote:"Explained REST clearly"}],managerObservations:[null,{sourceId:"question-2"},{sourceId:"question-2"}]};
  const sections=verifyFeedbackExtracts(output,sources);
  assert.equal(sections[0].items[0].quote,"Explained REST");
  assert.deepEqual(sections[1].items,[]);
  assert.equal(sections[2].items[0].quote,"Could not explain SQL");
  assert.deepEqual(sections[3].items,[{sourceId:"question-1",quote:"Could not explain SQL"}]);
  assert.deepEqual(sections[4].items,[{sourceId:"question-2",quote:"Explained REST clearly"}]);
  assert.throws(()=>verifyFeedbackExtracts({claimVerification:[{sourceId:"question-2"}]},sources),/no supported observations/);
});
test("Qwen generates a summary from gap-only interview even if it incorrectly includes claim findings",async t=>{
  const gapPack={...pack,questions:pack.questions.map(q=>({...q,kind:"gap"}))};
  const checked=validateAssessment(body,gapPack,criteria);
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const request=JSON.parse(options.body);
    assert.ok(!request.format.required.includes("claimVerification"));
    assert.deepEqual(JSON.parse(request.messages[1].content).claimSourceIds,[]);
    const output={overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths",quote:"Fabricated"}],weaknesses:[],claimVerification:[{sourceId:"question-2",quote:"Explained REST clearly"}],managerObservations:[]};
    return {ok:true,json:async()=>({message:{content:JSON.stringify(output)}})};
  });
  const {summary,error}=await summariseAssessment({...checked,pack:gapPack,criteria});
  assert.equal(error,null);
  assert.equal(summary.sections[0].items[0].quote,"Mixed performance");
  assert.equal(summary.sections[1].items[0].quote,"Practical examples");
  assert.deepEqual(summary.sections[3].items,[]);
  assert.ok(!summary.summary.includes("Fabricated"));
});
test("Qwen connection failure and invalid output report different errors without creating a result",async t=>{
  const mock=t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("fetch failed",{cause:{code:"ECONNREFUSED"}});});
  const checked=validateAssessment(body,pack,criteria);
  const failed=await summariseAssessment({...checked,pack,criteria});
  assert.equal(failed.summary,null);assert.equal(failed.error,"connection");assert.equal(failed.relevance.contextualStatus,"unavailable");
  mock.mock.mockImplementation(async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({overall:[{sourceId:"unknown"}]})}})}));
  const invalid=await summariseAssessment({...checked,pack,criteria});
  assert.equal(invalid.summary,null);assert.equal(invalid.error,"invalid_response");assert.equal(invalid.relevance.contextualStatus,"unavailable");
});
const response=()=>({code:200,data:null,status(n){this.code=n;return this},json(data){this.data=data;return this}});
const request=(payload=body,userId=3)=>({params:{id:"7"},user:{id:userId},body:payload});
function mockDb(t,{security=[],draft=null,closed=false,submitted=false,activePack=pack}={}){
  const calls=[];
  t.mock.method(pool,"connect",async()=>({release(){},query:async(sql,params)=>{
    calls.push([sql,params]);
    if(sql.startsWith("SELECT i.*,a.status"))return {rows:[{id:7,interviewer_id:3,status:closed?"completed":"scheduled",application_status:"interview",application_id:12,rubric_id:2,interview_rubric_id:5}]};
    if(sql.includes("SELECT status FROM cv_security_flags"))return {rows:security};
    if(sql.startsWith("SELECT id FROM scorecards"))return {rows:submitted?[{id:4}]:[]};
    if(sql.startsWith("SELECT * FROM interview_candidate_questions"))return {rows:[activePack]};
    if(sql.includes("FROM interview_rubric_criteria"))return {rows:criteria};
    if(sql.startsWith("SELECT * FROM interview_assessment_drafts"))return {rows:draft?[draft]:[]};
    if(sql.includes("FROM screenings WHERE"))return {rows:[{id:9,total_awarded:50,total_max:100,summary:"SQL",skills:["SQL"]}]};
    if(sql.includes("FROM rubric_criteria c LEFT JOIN"))return {rows:[{id:1,name:"SQL",description:"Must-have",max_points:100,evidence_status:"verified",evidence_quote:"SQL"}]};
    if(sql.includes("INSERT INTO interview_assessment_drafts"))return {rows:[{revision:params[3],payload:JSON.parse(params[4]),ai_summary:params[5]?JSON.parse(params[5]):null,summary_error:params[7]??null,feedback_relevance:JSON.parse(params[8])}]};
    return {rows:[],rowCount:1};
  }}));
  return calls;
}
test("draft with unanswered question saves without moving the candidate",async t=>{
  const calls=mockDb(t);const p=structuredClone(body);p.questionRatings[0].points=null;
  const res=response();await saveAssessmentDraft(request(p),res);
  assert.equal(res.code,200);assert.equal(res.data.draft.payload.questionRatings[0].points,null);
  assert.ok(!calls.some(([sql])=>sql.includes("UPDATE applications")||sql.includes("INSERT INTO scorecards")));
});
test("failed summary generation saves original assessment and persists the precise failure",async t=>{
  const calls=mockDb(t);
  t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("fetch failed");});
  const res=response();await generateAssessmentSummary(request(),res);
  assert.equal(res.code,200);assert.equal(res.data.available,false);
  assert.equal(res.data.summaryError,"connection");
  assert.equal(res.data.draft.summary_error,"connection");
  assert.equal(res.data.draft.feedback_relevance.contextualStatus,"unavailable");
  assert.equal(res.data.draft.payload.questionRatings[0].points,0);
  assert.ok(!calls.some(([sql])=>sql.includes("UPDATE applications")||sql.includes("INSERT INTO scorecards")));
});
test("a failed regeneration retains an existing summary rather than overwriting it",async t=>{
  const checked=validateAssessment(body,pack,criteria);
  const prior={engine:"Ollama (qwen3:4b)",summary:"Earlier grounded summary",digest:assessmentDigest(checked.payload,5,2)};
  mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,ai_summary:prior}});
  t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("fetch failed");});
  const res=response();await generateAssessmentSummary(request({...body,draftRevision:1}),res);
  assert.equal(res.data.available,false);assert.deepEqual(res.data.draft.ai_summary,prior);
  assert.equal(res.data.draft.summary_error,"connection");
});
test("successful generation clears the error and stores only grounded notes",async t=>{
  const checked=validateAssessment(body,pack,criteria);
  mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,summary_error:"connection"}});
  t.mock.method(globalThis,"fetch",async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({overall:[{sourceId:"feedback-overall"}],claimVerification:[{sourceId:"question-2"}]})}})}));
  const res=response();await generateAssessmentSummary(request({...body,draftRevision:1}),res);
  assert.equal(res.data.available,true);assert.equal(res.data.summaryError,null);assert.equal(res.data.draft.summary_error,null);
  assert.equal(res.data.draft.ai_summary.sections[0].items[0].quote,"Mixed performance");
  assert.deepEqual(res.data.draft.ai_summary.sections[3].items,[]);
});
test("relevance check flags explicit appearance and personal notes but keeps technical terminology unflagged",()=>{
  const p=structuredClone(body);
  p.feedback.strengths="Good speaking, good posture, nice face";
  p.feedback.improvements="Skin care, networking";
  p.questionRatings[0].notes="Explained the security posture, account age and beautiful UI.";
  const result=feedbackRelevance(p,"digest");
  assert.deepEqual(result.flags.map(f=>f.sourceId),["feedback-strengths:3","feedback-improvements:1"]);
  assert.equal(result.flags[0].originalNote,"nice face");
  assert.deepEqual(result.flags[0].matches[0].phrases,["nice face"]);
  assert.equal(result.flags[1].matches[0].code,"appearance");
  assert.equal(p.questionRatings[0].points,0);
});
test("Qwen never receives a flagged note or promotes it to a strength even if the model returns its sourceId",async t=>{
  const p=structuredClone(body);p.feedback.strengths="Good speaking, nice face";p.feedback.improvements="Skin care";
  const checked=validateAssessment(p,pack,criteria);
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    assert.doesNotMatch(sent.messages[1].content,/nice face|Skin care/);
    assert.ok(!sent.format.properties.strengths.items.properties.sourceId.enum.includes("feedback-strengths:2"));
    assert.ok(sent.format.properties.strengths.items.properties.sourceId.enum.includes("feedback-strengths:1"));
    return {ok:true,json:async()=>({message:{content:JSON.stringify({overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}],weaknesses:[{sourceId:"feedback-improvements"}]})}})};
  });
  const {summary,error}=await summariseAssessment({...checked,pack,criteria});
  assert.equal(error,null);assert.equal(summary.relevanceVersion,RELEVANCE_VERSION);
  assert.match(summary.summary,/Mixed performance/);assert.doesNotMatch(summary.summary,/nice face|Skin care/);
  assert.deepEqual(summary.sections[1].items,[{sourceId:"feedback-strengths:1",quote:"Good speaking"}]);assert.deepEqual(summary.sections[2].items,[]);
});
test("save flags original notes and audit them even before the AI summary is requested",async t=>{
  const calls=mockDb(t);const p=structuredClone(body);p.feedback.strengths="Nice face";
  const res=response();await saveAssessmentDraft(request(p),res);
  assert.equal(res.code,200);assert.equal(res.data.draft.feedback_relevance.flags[0].originalNote,"Nice face");
  const audit=calls.find(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_checked");
  assert.equal(audit[1][4].flags[0].originalNote,"Nice face");assert.equal(res.data.draft.payload.feedback.strengths,"Nice face");
});
test("flagged feedback cannot be submitted without a current human review; marks, notes and reviewer rationale are preserved",async t=>{
  const calls=mockDb(t);const p=structuredClone(body);p.feedback.strengths="Nice face";
  let res=response();await submitScorecard(request(p),res);assert.equal(res.code,409);
  const checked=validateAssessment(p,pack,criteria);const digest=assessmentDigest(checked.payload,5,2);
  res=response();await submitScorecard(request({...p,relevanceReview:{digest:"a".repeat(64),reason:"Reviewed"}}),res);assert.equal(res.code,409);
  res=response();await submitScorecard(request({...p,relevanceReview:{digest,reason:"Appearance excluded as unrelated to the rubric."}}),res);
  assert.equal(res.code,201);assert.equal(res.data.total,62);
  const score=calls.find(([sql])=>sql.includes("INSERT INTO scorecards"));
  const stored=JSON.parse(score[1][13]);assert.equal(stored.review.actorId,3);assert.equal(stored.review.reason,"Appearance excluded as unrelated to the rubric.");
  assert.equal(JSON.parse(score[1][6]).strengths,"Nice face");
  assert.ok(calls.some(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_reviewed"));
});
test("an earlier summary containing flagged feedback requires regeneration or explicit omission",async t=>{
  const p=structuredClone(body);p.feedback.strengths="Nice face";
  const checked=validateAssessment(p,pack,criteria),digest=assessmentDigest(checked.payload,5,2);
  const prior={engine:"Ollama",digest,summary:"Nice face",sections:[{heading:"Strengths",items:[{sourceId:"feedback-strengths",quote:"Nice face"}]}]};
  const relevance=feedbackRelevance(checked.payload,digest);
  assert.ok(summaryNeedsRelevanceRefresh(prior,relevance));
  assert.ok(summaryNeedsRelevanceRefresh({...prior,relevanceVersion:RELEVANCE_VERSION},relevance));
  mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,ai_summary:prior,feedback_relevance:relevance}});
  const requestBody={...p,draftRevision:1,relevanceReview:{digest,reason:"Not job-related"}};
  let res=response();await submitScorecard(request(requestBody),res);assert.equal(res.code,409);
  res=response();await submitScorecard(request({...requestBody,omitSummary:true}),res);assert.equal(res.code,201);
});
test("revising flagged feedback keeps previous original observation in audit history",async t=>{
  const old=structuredClone(body);old.feedback.strengths="Nice face";
  const checked=validateAssessment(old,pack,criteria),digest=assessmentDigest(checked.payload,5,2);
  const calls=mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,feedback_relevance:feedbackRelevance(checked.payload,digest)}});
  const res=response();await saveAssessmentDraft(request({...body,draftRevision:1}),res);
  assert.equal(res.code,200);assert.deepEqual(res.data.draft.feedback_relevance.flags,[]);
  const audit=calls.find(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_checked");
  assert.equal(audit[1][4].previousFlags[0].originalNote,"Nice face");
});
test("revising a legacy draft before its first relevance check keeps the flagged original observation",async t=>{
  const old=structuredClone(body);old.feedback.strengths="Nice face";
  const checked=validateAssessment(old,pack,criteria);
  const calls=mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload}});
  const res=response();await saveAssessmentDraft(request({...body,draftRevision:1}),res);
  assert.equal(res.code,200);assert.deepEqual(res.data.draft.feedback_relevance.flags,[]);
  const audit=calls.find(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_checked");
  assert.equal(audit[1][4].previousFlags[0].originalNote,"Nice face");
});
test("AI contextual concerns are persisted and audited with a summary in the same request",async t=>{
  const calls=mockDb(t);const p=structuredClone(body);p.feedback.strengths="Would look good representing the company.";
  let qwenCalls=0;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    qwenCalls++;
    const sent=JSON.parse(options.body);
    assert.ok(sent.format.required.includes("potentialConcerns"));
    assert.match(sent.messages[1].content,/Would look good representing the company/);
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[{sourceId:"feedback-strengths",category:"appearance"}],
      overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths"}]
    })}})};
  });
  const res=response();await generateAssessmentSummary(request(p),res);
  assert.equal(res.code,200);assert.equal(qwenCalls,1);assert.equal(res.data.available,true);
  const draft=res.data.draft;
  assert.equal(draft.feedback_relevance.contextualStatus,"checked");
  assert.equal(draft.feedback_relevance.flags[0].matches[0].method,"ai");
  assert.equal(draft.feedback_relevance.flags[0].originalNote,p.feedback.strengths);
  assert.doesNotMatch(draft.ai_summary.summary,/look good representing/);
  assert.equal(draft.payload.questionRatings[1].points,12);
  const audit=calls.find(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_checked");
  assert.equal(audit[1][4].flags[0].matches[0].method,"ai");
});
test("persisted AI concerns survive failed regeneration and require human review on submission",async t=>{
  const p=structuredClone(body);p.feedback.strengths="Would look good representing the company.";
  const checked=validateAssessment(p,pack,criteria),digest=assessmentDigest(checked.payload,5,2);
  const relevance=feedbackRelevance(checked.payload,digest,null,{status:"checked",concerns:[{sourceId:"feedback-strengths",category:"appearance"}]});
  const calls=mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,feedback_relevance:relevance}});
  t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("fetch failed");});
  let res=response();await generateAssessmentSummary(request({...p,draftRevision:1}),res);
  assert.equal(res.code,200);assert.equal(res.data.draft.feedback_relevance.contextualStatus,"unavailable");
  assert.equal(res.data.draft.feedback_relevance.flags[0].sourceId,"feedback-strengths");
  res=response();await submitScorecard(request({...p,draftRevision:1}),res);assert.equal(res.code,409);
  res=response();await submitScorecard(request({...p,draftRevision:1,relevanceReview:{digest,reason:"Not job-related; considered separately."}}),res);
  assert.equal(res.code,201);assert.equal(res.data.total,62);
  const score=calls.find(([sql])=>sql.includes("INSERT INTO scorecards"));
  assert.equal(JSON.parse(score[1][13]).flags[0].matches[0].method,"ai");
  assert.equal(JSON.parse(score[1][13]).review.reason,"Not job-related; considered separately.");
  assert.equal(JSON.parse(score[1][6]).strengths,p.feedback.strengths);
});
test("editing unrelated marks does not erase an AI concern; editing its source records original in the audit history",async t=>{
  const p=structuredClone(body);p.feedback.strengths="Would look good representing the company.";
  const checked=validateAssessment(p,pack,criteria),digest=assessmentDigest(checked.payload,5,2);
  const relevance=feedbackRelevance(checked.payload,digest,null,{status:"checked",concerns:[{sourceId:"feedback-strengths",category:"appearance"}]});
  const calls=mockDb(t,{draft:{revision:1,rubric_id:5,question_revision:2,payload:checked.payload,feedback_relevance:relevance}});
  p.questionRatings[1].points=10;
  let res=response();await saveAssessmentDraft(request({...p,draftRevision:1}),res);
  assert.equal(res.code,200);assert.equal(res.data.draft.feedback_relevance.flags.length,1);assert.equal(res.data.draft.feedback_relevance.contextualStatus,"not_run");
  res=response();await saveAssessmentDraft(request({...body,draftRevision:1}),res);
  assert.equal(res.code,200);assert.deepEqual(res.data.draft.feedback_relevance.flags,[]);
  const audit=calls.find(([sql,args])=>sql.includes("INSERT INTO audit_logs")&&args[1]==="interview.feedback_relevance_checked");
  assert.equal(audit[1][4].previousFlags[0].originalNote,"Would look good representing the company.");
});
test("submitted marks are server-calculated and original notes are saved even without AI summary",async t=>{
  const calls=mockDb(t);const res=response();await submitScorecard(request(),res);
  assert.equal(res.code,201);assert.equal(res.data.total,62);
  const insert=calls.find(([sql])=>sql.includes("INSERT INTO scorecards"));
  assert.deepEqual(JSON.parse(insert[1][1]),[{criterionId:10,points:12},{criterionId:11,points:50}]);
  assert.equal(insert[1][9],null);assert.equal(JSON.parse(insert[1][4])[0].points,0);
  assert.ok(calls.some(([sql])=>sql.includes("decision_pending")));assert.ok(calls.some(([sql])=>sql.includes("INSERT INTO notifications")));
});
test("locked security flags block draft, assessment and summary",async t=>{
  const calls=mockDb(t,{security:[{status:"pending_review"}]});
  for(const handler of [saveAssessmentDraft,submitScorecard,generateAssessmentSummary]){const res=response();await handler(request(),res);assert.equal(res.code,409);}
  assert.ok(!calls.some(([sql])=>sql.includes("INSERT INTO scorecards")||sql.includes("INSERT INTO interview_assessment_drafts")));
});
test("stale summary is rejected unless explicitly omitted; stale version cannot be submitted",async t=>{
  const calls=mockDb(t,{draft:{revision:1,ai_summary:{digest:"old"}}});
  const p={...body,draftRevision:1};let res=response();await submitScorecard(request(p),res);assert.equal(res.code,409);
  res=response();await submitScorecard(request({...p,questionRevision:1,omitSummary:true}),res);assert.equal(res.code,409);
  res=response();await submitScorecard(request({...p,omitSummary:true}),res);assert.equal(res.code,201);
  assert.equal(calls.filter(([sql])=>sql.includes("INSERT INTO scorecards")).length,1);
});
test("submitted scorecards cannot be duplicated or edited",async t=>{
  const calls=mockDb(t,{submitted:true});for(const handler of [saveAssessmentDraft,submitScorecard]){const res=response();await handler(request(),res);assert.equal(res.code,409);}
  assert.ok(!calls.some(([sql])=>sql.includes("INSERT INTO scorecards")));
});
test("candidate, HR and hiring manager cannot use interviewer assessment write routes",async()=>{
  const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
  try{for(const role of ["candidate","hr","hiring_manager","management"])for(const [method,path] of [["PUT","draft"],["POST","assessment-summary"],["POST","scorecard"]]){
    const res=await fetch(`http://127.0.0.1:${server.address().port}/api/interviews/7/${path}`,{method,headers:{Authorization:"Bearer "+jwt.sign({id:4,role},config.jwtSecret),"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal(res.status,403);
  }}finally{await new Promise(r=>server.close(r));}
});
