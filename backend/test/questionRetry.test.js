import test from "node:test";
import assert from "node:assert/strict";
import { pool } from "../src/db/pool.js";
import { generateCandidateQuestions } from "../src/controllers/candidateQuestionController.js";
import { prepareGeneratedQuestions, parseModelQuestions } from "../src/services/candidateInterviewQuestions.js";
import { allocateQuestionMarks } from "../src/services/interviewAssessment.js";

const cv="Built REST APIs using Node.js.";
const rows=[
  {id:1,name:"Troubleshooting",description:"Must-have",max_points:50,evidence_status:"not_found",evidence_quote:"",awarded:0,rating:0},
  {id:2,name:"Hardware maintenance",description:"Must-have",max_points:30,evidence_status:"not_found",evidence_quote:"",awarded:0,rating:0},
  {id:3,name:"Account permissions",description:"Nice-to-have",max_points:20,evidence_status:"not_found",evidence_quote:"",awarded:0,rating:0},
];
const criteria=rows.map(r=>({id:r.id+100,name:r.name,maxPoints:r.max_points,sourceCriterionId:r.id}));
const gap=(id,question,extra={})=>({criterionId:id,kind:"gap",question,...extra});
const mockDb=t=>t.mock.method(pool,"query",async(sql)=>{
  if(sql.includes("FROM interviews i JOIN applications"))return {rows:[{id:4,status:"scheduled",application_status:"interview",rubric_id:7,interview_rubric_id:8,application_id:42,title:"IT Support",description:"Maintain employee devices and accounts"}]};
  if(sql.includes("FROM screenings WHERE"))return {rows:[{id:9,total_awarded:0,total_max:100,anonymised_text:cv,summary:"Developer",skills:["Node.js"]}]};
  if(sql.includes("FROM rubric_criteria c LEFT JOIN"))return {rows};
  if(sql.includes("FROM interview_rubric_criteria"))return {rows:criteria};
  return {rows:[]};
});
const response=()=>({code:200,data:null,status(n){this.code=n;return this},json(data){this.data=data;return this}});
const generate=async()=>{const res=response();await generateCandidateQuestions({params:{id:"4"},user:{id:3}},res);assert.equal(res.code,200);return res.data;};
const reply=questions=>new Response(JSON.stringify({message:{content:JSON.stringify({questions})}}),{status:200});

test("Qwen keeps first-pass valid questions, retries only uncovered HR skills and preserves 100 marks",async t=>{
  mockDb(t);
  let calls=0;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const request=JSON.parse(options.body);
    const data=JSON.parse(request.messages[1].content);
    calls++;
    assert.deepEqual(request.format.properties.questions.items.properties.kind.enum,["gap"]);
    assert.ok(!("assessmentCriterionId" in request.format.properties.questions.items.properties));
    assert.ok(data.criteria.every(c=>c.id===c.criterionId&&c.allowedKinds.join()==="gap"));
    if(calls===1){
      assert.deepEqual(data.requestedSkillIds,[1,2,3]);
      return reply([gap(1,"How would you diagnose a printer error?",{assessmentCriterionId:"unneeded mapping"}),
        gap(1,"How would you diagnose a printer error?"),
        {...gap(2,"Describe your hardware project."),kind:"claim",cvQuote:"Invented hardware project"},
        gap(3,"How would you reset a password?",{cvQuote:"Invented account experience"})]);
    }
    assert.deepEqual(data.requestedSkillIds,[2,3]);
    assert.equal(data.previouslyAccepted.length,1);
    return reply([gap(2,"How would you check a laptop that will not boot?"),gap(3,"How would you safely reset a password?"),gap(1,"Explain another printer issue.")]);
  });
  const result=await generate();
  assert.equal(calls,2);assert.equal(result.generation.modelCount,3);assert.equal(result.generation.recoveredCount,2);
  assert.equal(result.generation.templateCount,0);assert.deepEqual(result.generation.retrySkillIds,[2,3]);
  assert.deepEqual(result.generation.exclusions,{duplicate:1,invalid_category:1,invalid_evidence:1,outside_retry_scope:1});
  assert.equal(result.discarded,4);assert.match(result.engine,/^Ollama/);
  assert.equal(result.questions[0].question,"How would you diagnose a printer error?");
  assert.ok(result.questions.every(q=>q.generationSource==="qwen"&&q.assessmentCriterionId===q.criterionId+100));
  const allocated=allocateQuestionMarks(result.questions,criteria);
  assert.equal(allocated.valid,true);assert.equal(allocated.questions.reduce((n,q)=>n+q.maxPoints,0),100);
});
test("templates fill only the skills still missing after a targeted retry",async t=>{
  mockDb(t);let calls=0;
  t.mock.method(globalThis,"fetch",async()=>++calls===1?reply([gap(1,"How do you diagnose an error?")]):reply([gap(2,"How do you replace a faulty cable?"),gap(3,"Explain your invented project",{cvQuote:"Not in CV"})]));
  const result=await generate();
  assert.equal(calls,2);assert.equal(result.generation.modelCount,2);assert.equal(result.generation.templateCount,1);
  assert.deepEqual(result.generation.templateSkillIds,[3]);
  assert.deepEqual(result.questions.map(q=>q.generationSource),["qwen","qwen","template"]);
  assert.equal(result.generation.exclusions.invalid_evidence,1);
  assert.equal(allocateQuestionMarks(result.questions,criteria).valid,true);
});
test("complete model coverage needs no extra AI call and no artificial question limit",async t=>{
  mockDb(t);let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return reply([...Array.from({length:12},(_,i)=>gap(1,`Explain troubleshooting scenario ${i+1}.`)),gap(2,"How do you check a disk error?"),gap(3,"How do you manage permissions?")]);});
  const result=await generate();
  assert.equal(calls,1);assert.equal(result.generation.modelCount,14);assert.equal(result.generation.templateCount,0);assert.equal(result.discarded,0);
});
test("Ollama connection failure is explicit and does not trigger another long inference request",async t=>{
  mockDb(t);let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;throw new TypeError("fetch failed");});
  const result=await generate();
  assert.equal(calls,1);assert.equal(result.generation.modelCount,0);assert.equal(result.generation.templateCount,3);
  assert.deepEqual(result.generation.failures,[{attempt:1,reason:"connection"}]);
  assert.ok(result.questions.every(q=>q.generationSource==="template"));
});
test("malformed JSON is retried once with the same grounded skills",async t=>{
  mockDb(t);let calls=0;
  t.mock.method(globalThis,"fetch",async()=>++calls===1?new Response(JSON.stringify({message:{content:"not valid JSON"}}),{status:200}):reply([gap(1,"How would you resolve a ticket?"),gap(2,"How would you diagnose failed RAM?"),gap(3,"How would you set permissions?")]));
  const result=await generate();assert.equal(calls,2);
  assert.equal(result.generation.recoveredCount,3);assert.equal(result.generation.templateCount,0);
  assert.deepEqual(result.generation.failures,[{attempt:1,reason:"invalid_response"}]);
});
test("exclusions distinguish unknown skill, category, evidence, duplicate and real mark budget",()=>{
  const skills=[{id:1,name:"Troubleshooting",maxPoints:1,awarded:0,evidenceStatus:"not_found"},{id:2,name:"Node.js",maxPoints:99,awarded:99,evidenceStatus:"verified",evidence:cv}];
  const shared=[{id:101,sourceCriterionId:1,maxPoints:1},{id:102,sourceCriterionId:2,maxPoints:99}];
  const good=gap(1,"How do you handle a printer issue?");
  const result=prepareGeneratedQuestions([good,good,gap(1,"How do you resolve an error?"),gap(99,"Unknown skill"),{...gap(1,"Describe your experience"),kind:"claim"},{criterionId:2,kind:"claim",question:"Explain unrelated experience",cvQuote:"Invented"}, {criterionId:2,kind:"claim",question:"How did you test the API?",cvQuote:cv}],skills,cv,shared);
  assert.deepEqual(result.exclusions,{duplicate:1,mark_budget:1,unknown_skill:1,invalid_category:1,invalid_evidence:1});
  assert.equal(result.modelCount,2);assert.equal(result.discarded,5);
});
test("model parsing ignores unnecessary mapping but does not accept malformed question objects",()=>{
  const result=parseModelQuestions([gap("1","What would you do?",{assessmentCriterionId:"not needed",cvQuote:null}),null,{},gap(2,"Other")],{shared:true,allowedIds:new Set([1])});
  assert.equal(result.questions.length,1);assert.equal(result.questions[0].assessmentCriterionId,null);
  assert.deepEqual(result.exclusions,{invalid_format:2,outside_retry_scope:1});
});

test("an empty model response is reported and retried before using templates",async t=>{
  mockDb(t);let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return reply([]);});
  const result=await generate();assert.equal(calls,2);assert.equal(result.generation.templateCount,3);
  assert.deepEqual(result.generation.failures,[{attempt:1,reason:"no_questions"},{attempt:2,reason:"no_questions"}]);
});
