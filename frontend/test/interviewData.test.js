import test from "node:test";
import assert from "node:assert/strict";
import { assessmentProgress,assessmentStatus,autoMapQuestions,blankAssessment,completeAssessment,completeQuestionAssessment,filterInterviews,questionAllocation,readiness } from "../src/pages/interviewer/interviewData.js";
const i={candidate_code:"CAND-2026-001",job_id:"test",status:"scheduled",application_status:"interview",questions_mapped:true,questions:[{questionId:1,assessmentCriterionId:1,maxPoints:16},{questionId:2,assessmentCriterionId:1,maxPoints:15}],criteria:[{id:1,maxPoints:31}]};
test("assigned candidates filter and readiness uses real eligibility",()=>{
  assert.equal(readiness(i),"Ready for Interview");
  assert.equal(assessmentStatus({...i,security_blocked:true}),"Preparation Required");
  assert.equal(filterInterviews([i],{search:"001",job:"test",status:"Ready for Interview"}).length,1);
  assert.equal(filterInterviews([i],{search:"002"}).length,0);
});
test("question marks and zero vs unanswered completion are calculated correctly",()=>{
  const p=blankAssessment(i);assert.equal(assessmentProgress(i.questions,p.questionRatings,i.criteria).completed,0);
  p.questionRatings[0]={questionId:1,points:0,notes:"Observed"};p.questionRatings[1]={questionId:2,points:10,notes:"Observed"};
  assert.deepEqual(assessmentProgress(i.questions,p.questionRatings,i.criteria),{totals:[{id:1,points:10,max:31}],points:10,max:31,completed:2,count:2});
  assert.equal(completeQuestionAssessment(i,p),true);
  assert.equal(completeAssessment(i,p),false);
  p.feedback={strengths:"a",improvements:"b",technical:"c",overall:"d",recommendation:"yes"};
  assert.equal(completeAssessment(i,p),true);
  assert.deepEqual(questionAllocation(i.questions,i.criteria).questions.map(q=>q.maxPoints),[16,15]);
});

import { ROLE_MENUS } from "../src/data/rbacData.js";
test("interviewer has four independent navigation tabs, with Interview Review last",()=>assert.deepEqual(ROLE_MENUS.interviewer.map(x=>x.key),["int-interviews","int-questions","int-assessment","int-review"]));
test("shared HR criterion mapping follows the original skill, not a client-supplied mapping",()=>{
  const c=[{id:11,sourceCriterionId:1,maxPoints:60},{id:12,sourceCriterionId:2,maxPoints:40}];
  const q=[{criterionId:1,assessmentCriterionId:12},{criterionId:2,assessmentCriterionId:null}];
  assert.deepEqual(autoMapQuestions(q,c).map(q=>q.assessmentCriterionId),[11,12]);
  assert.deepEqual(questionAllocation(q,c).questions.map(q=>q.maxPoints),[60,40]);
  assert.equal(questionAllocation(q.slice(0,1),c).valid,false);
});

test("summary errors tell the interviewer what failed instead of treating missing summaries as a model failure",async()=>{
  const {summaryErrorMessage}=await import("../src/pages/interviewer/interviewData.js");
  assert.match(summaryErrorMessage("connection"),/connect to Ollama/);
  assert.match(summaryErrorMessage("invalid_response"),/usable observations/);
  assert.match(summaryErrorMessage("timeout"),/did not respond in time/);
});
