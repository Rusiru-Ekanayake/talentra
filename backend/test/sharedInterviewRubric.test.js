import test from "node:test";
import assert from "node:assert/strict";
import { prepareGeneratedQuestions,groundQuestion } from "../src/services/candidateInterviewQuestions.js";
import { allocateQuestionMarks,autoMapQuestions,enrichQuestion,questionFocus,validQuestionMapping } from "../src/services/interviewAssessment.js";
import { ensureSharedInterviewRubric } from "../src/services/interviewRubrics.js";

const cv="Developed Python REST APIs. Developed React dashboards. Managed PostgreSQL queries.";
const skills=[
 {id:1,name:"Python",maxPoints:30,awarded:30,evidenceStatus:"verified",evidence:"Developed Python REST APIs."},
 {id:2,name:"React",maxPoints:25,awarded:10,evidenceStatus:"verified",evidence:"Developed React dashboards."},
 {id:3,name:"PostgreSQL",maxPoints:20,awarded:15,evidenceStatus:"verified",evidence:"Managed PostgreSQL queries."},
 {id:4,name:"Docker",maxPoints:25,awarded:0,evidenceStatus:"not_found",evidence:""},
];
const criteria=skills.map(s=>({id:s.id+100,name:s.name,maxPoints:s.maxPoints,sourceCriterionId:s.id}));
test("zero, low, partial and full screening marks select useful question strategies",()=>{
  assert.deepEqual(skills.map(questionFocus),["Claim verification","Fundamentals","Depth assessment","Gap assessment"]);
  assert.equal(questionFocus({...skills[0],evidenceStatus:"not_found"}),"Gap assessment");
  assert.equal(groundQuestion({kind:"claim",question:"Explain Docker",cvQuote:"Developed Python REST APIs."},{...skills[3],evidenceStatus:"verified",evidence:"Developed Python REST APIs."},cv),null);
});
test("AI mapping is determined by the HR skill, with coverage for all skills and the same maximum marks",()=>{
  const result=prepareGeneratedQuestions([
    {criterionId:1,kind:"claim",question:"How did you validate API requests?",cvQuote:skills[0].evidence,assessmentCriterionId:104},
    {criterionId:4,kind:"gap",question:"How would you package an API in Docker?",cvQuote:skills[0].evidence,assessmentCriterionId:101}
  ],skills,cv,criteria);
  assert.equal(result.modelCount,2);assert.equal(result.questions.length,4);
  const pack=result.questions.map((q,i)=>enrichQuestion(q,skills.find(s=>s.id===q.criterionId),i));
  const allocated=allocateQuestionMarks(pack,criteria);
  assert.equal(allocated.valid,true);
  assert.equal(allocated.questions.reduce((n,q)=>n+q.maxPoints,0),100);
  assert.ok(allocated.questions.every(q=>q.assessmentCriterionId===q.criterionId+100));
  assert.equal(validQuestionMapping({questions:allocated.questions,assessment_rubric_id:5},5,criteria),true);
  const tampered=allocated.questions.map(q=>({...q,assessmentCriterionId:q.criterionId===1?104:q.criterionId===4?101:q.assessmentCriterionId}));
  assert.equal(validQuestionMapping({questions:tampered,assessment_rubric_id:5},5,criteria),false);
  assert.equal(autoMapQuestions(tampered,criteria)[0].assessmentCriterionId,101);
});
test("one original rubric version is reused and new versions are copied from HR rather than model output",async()=>{
  const calls=[];
  const db={query:async(sql,args)=>{calls.push([sql,args]);if(sql.startsWith("SELECT id FROM interview_rubrics"))return {rows:args[0]===1?[{id:10}]:[]};if(sql.startsWith("SELECT id,created_by"))return {rows:[{id:2,created_by:7}]};if(sql.startsWith("INSERT INTO interview_rubrics"))return {rows:[{id:11}]};return {rowCount:4,rows:[]}}};
  assert.equal((await ensureSharedInterviewRubric(db,"job",1)).id,10);
  assert.equal(calls.length,1);
  assert.equal((await ensureSharedInterviewRubric(db,"job",2)).id,11);
  assert.ok(calls.some(([sql,args])=>sql.includes("FROM rubric_criteria WHERE rubric_id=$2")&&args[1]===2));
});
