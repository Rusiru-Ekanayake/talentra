import test from "node:test";
import assert from "node:assert/strict";
import { prepareGeneratedQuestions,groundQuestion,validateCandidateQuestions } from "../src/services/candidateInterviewQuestions.js";
import { enrichQuestion } from "../src/services/interviewAssessment.js";
const shared=[{id:101,name:"Practical knowledge",maxPoints:100}];
const skills=(python,docker)=>[
 {id:1,name:"Python",description:"Must-have",evidenceStatus:python?"verified":"not_found",rating:python?3:0,evidence:python},
 {id:2,name:"Docker",description:"Nice-to-have",evidenceStatus:docker?"verified":"not_found",rating:docker?3:0,evidence:docker}
];
const a="Developed Python REST APIs for inventory tracking.";
const b="Containerised microservices with Docker.";
test("same vacancy generates different claim and gap questions anchored in each individual's CV",()=>{
  const candidateA=prepareGeneratedQuestions([
    {criterionId:1,kind:"claim",question:"How did you handle invalid inventory requests?",cvQuote:a,assessmentCriterionId:101},
    {criterionId:2,kind:"gap",question:"How would you containerise that API?",cvQuote:a,assessmentCriterionId:101}
  ],skills(a,""),a,shared);
  const candidateB=prepareGeneratedQuestions([
    {criterionId:1,kind:"gap",question:"How would you implement a Python API for those services?",cvQuote:b,assessmentCriterionId:101},
    {criterionId:2,kind:"claim",question:"How did the services communicate across containers?",cvQuote:b,assessmentCriterionId:101}
  ],skills("",b),b,shared);
  assert.equal(candidateA.modelCount,2);assert.equal(candidateB.modelCount,2);
  assert.equal(candidateA.questions[0].kind,"claim");assert.equal(candidateB.questions[0].kind,"gap");
  assert.match(candidateA.questions[0].question,/inventory tracking/);
  assert.match(candidateB.questions[1].question,/Containerised microservices/);
  assert.ok(candidateA.questions.every(q=>q.assessmentCriterionId===101));
  assert.ok(validateCandidateQuestions(candidateA.questions,skills(a,"")));
  const enriched=enrichQuestion(candidateA.questions[1],skills(a,"")[1],1);
  assert.equal(enriched.contextQuote,a);assert.equal(enriched.evidence,"");
});
test("invented and cross-candidate quotes are rejected without losing valid model questions",()=>{
  const correct={criterionId:1,kind:"claim",question:"How did you handle invalid inventory requests?",cvQuote:a,assessmentCriterionId:999};
  const result=prepareGeneratedQuestions([
    correct,
    {...correct,question:"How did you deploy microservices?",cvQuote:b},
    {criterionId:2,kind:"gap",question:"How would you containerise that API?",cvQuote:a,assessmentCriterionId:101},
    {criterionId:2,kind:"claim",question:"Explain your Docker project",cvQuote:a},
  ],skills(a,""),a,shared);
  assert.equal(result.modelCount,2);assert.equal(result.discarded,2);
  assert.equal(result.questions.length,2);
  assert.equal(result.questions[0].assessmentCriterionId,null);
  assert.ok(!JSON.stringify(result).includes(b));
});
test("unverified claim cannot be approved, even when its quote exists elsewhere in the CV",()=>{
  assert.equal(groundQuestion({kind:"claim",question:"Explain the project",cvQuote:b},skills(a,"")[0],a+" "+b),null);
  assert.equal(groundQuestion({kind:"claim",question:"Explain Docker",cvQuote:b},skills(a,"")[1],a+" "+b),null);
  assert.equal(groundQuestion({kind:"gap",question:"How would you apply Docker?",cvQuote:"Invented"},skills(a,"")[1],a),null);
  assert.equal(groundQuestion({kind:"claim",question:"Describe your work"},skills(a,"")[0],a).cvQuote,a);
});
test("valid model questions stay intact when one applicable category needs a template",()=>{
  const result=prepareGeneratedQuestions([{criterionId:1,kind:"claim",question:"How did you design the API?",cvQuote:a}],skills(a,""),a,shared);
  assert.equal(result.modelCount,1);
  assert.ok(result.questions.some(q=>q.kind==="gap"));
  assert.ok(result.questions[0].question.includes(a));
});
test("no arbitrary question count or length restriction, and weak claims can also be assessed as gaps",()=>{
  const weak={...skills(a,"")[0],rating:1};
  const questions=Array.from({length:34},(_,i)=>({criterionId:1,kind:i===0?"gap":"claim",question:`Explain scenario ${i}. `+"Explain your approach in practical detail. ".repeat(20),cvQuote:a}));
  const pack=prepareGeneratedQuestions(questions,[weak],a,shared);
  assert.equal(pack.modelCount,34);assert.equal(pack.questions.length,34);
  assert.ok(pack.questions.every(q=>q.question.length>500));
});
