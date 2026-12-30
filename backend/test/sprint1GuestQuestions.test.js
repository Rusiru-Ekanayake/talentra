import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {pool} from "../src/db/pool.js";
import {config} from "../src/config/env.js";
import {app} from "../src/app.js";
import {guestApplySchema,trackingSchema,trackingHash,makeTrackingCode,submitGuestApplication,trackGuestApplication} from "../src/controllers/guestApplicationController.js";
import {generateCandidateQuestions,approveCandidateQuestions} from "../src/controllers/candidateQuestionController.js";
import {candidateQuestionsSchema,fallbackCandidateQuestions,validateCandidateQuestions} from "../src/services/candidateInterviewQuestions.js";
const response=()=>({code:200,data:null,headers:{},set(k,v){this.headers[k]=v;return this},status(n){this.code=n;return this},json(v){this.data=v;return this}});
const guestBody=guestApplySchema.parse({jobId:"software-engineer",email:"EXAMPLE@EXAMPLE.COM",fullName:"Example Name"});
const cvUpload={text:"Synthetic CV: Python professional experience and relevant software project details.",path:"/test/synthetic.pdf",originalName:"sample.pdf"};
const privateCode="123456789012345678901234";
const row={id:42,candidate_code:"CAND-2026-042",tracking_code_hash:trackingHash(privateCode),status:"shortlisted",title:"Software Engineer",applied_at:new Date(),status_updated_at:new Date()};
test("guest form requires email and normalises it; lookup requires private code",()=>{
  assert.equal(guestBody.email,"example@example.com");
  assert.equal(guestApplySchema.safeParse({jobId:"x"}).success,false);
  assert.equal(trackingSchema.safeParse({candidateCode:"CAND-2026-042"}).success,false);
  assert.equal(trackingSchema.safeParse({candidateCode:"CAND-2026-042",trackingCode:privateCode}).success,true);
});
test("guest CV submission creates an ID, a separate random secret, private hash and initial notification atomically",async t=>{
  const calls=[];
  t.mock.method(pool,"connect",async()=>({query:async(sql,params)=>{
    calls.push([sql,params]);
    if(sql.startsWith("SELECT id FROM jobs"))return {rows:[{id:"software-engineer"}]};
    if(sql.startsWith("SELECT 1 FROM applications"))return {rows:[]};
    if(sql.startsWith("SELECT nextval"))return {rows:[{id:42}]};
    return {rows:[],rowCount:1};
  },release(){}}));
  const req={body:guestBody,cvUpload},res=response();
  await submitGuestApplication(req,res);
  assert.equal(res.code,201);assert.match(res.data.candidateCode,/^CAND-\d{4}-042$/);
  assert.match(res.data.trackingCode,/^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){2}$/);assert.equal(req.cvPersisted,true);
  const insert=calls.find(([sql])=>sql.includes("INSERT INTO applications"));
  assert.equal(insert[1][9],trackingHash(res.data.trackingCode));assert.notEqual(insert[1][9],res.data.trackingCode);
  assert.ok(calls.some(([sql])=>sql.includes("INSERT INTO notifications")));
  assert.ok(calls.some(([sql])=>sql==="COMMIT"));assert.equal(res.headers["Cache-Control"],"no-store");
});
test("duplicate guest applications are rejected before insert",async t=>{
  t.mock.method(pool,"connect",async()=>({query:async(sql)=>({rows:sql.startsWith("SELECT id FROM jobs")?[{id:"software-engineer"}]:sql.startsWith("SELECT 1 FROM applications")?[{exists:true}]:[]}),release(){}}));
  const res=response();await submitGuestApplication({body:guestBody,cvUpload},res);assert.equal(res.code,409);
});
test("wrong private code and unknown ID return the same message; no status returned",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>({rows:args[0]===row.candidate_code?[row]:[]}));
  const bad=response(),missing=response();
  await trackGuestApplication({body:{candidateCode:row.candidate_code,trackingCode:"x".repeat(24)}},bad);
  await trackGuestApplication({body:{candidateCode:"CAND-2026-099",trackingCode:privateCode}},missing);
  assert.equal(bad.code,404);assert.deepEqual(bad.data,missing.data);
});
test("valid guest lookup returns current status and approved updates only",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>sql.includes("JOIN jobs")?{rows:[{...row,candidate_email:"hidden@example.com",cv_text:"secret",hrNotes:"secret"}]}:{rows:[{message:"You have been shortlisted.",sent_at:new Date()}]});
  const res=response();await trackGuestApplication({body:{candidateCode:row.candidate_code,trackingCode:privateCode}},res);
  assert.equal(res.data.status,"shortlisted");assert.equal(res.data.updates.length,1);
  assert.doesNotMatch(JSON.stringify(res.data),/hidden@example|tracking_code_hash|secret/);
  assert.equal(res.headers["Cache-Control"],"no-store");
});
const criteria=[
  {id:1,name:"Python",description:"Use Python",max_points:10,evidence_status:"verified",evidence_quote:"Developed Python scripts"},
  {id:2,name:"Docker",description:"Build containers",max_points:10,evidence_status:"not_found",evidence_quote:""}
];
const contextRows=(sql,args)=>{
  if(sql.includes("FROM interviews i JOIN applications"))return {rows:args[1]===7?[{id:4,status:"scheduled",rubric_id:2,application_id:42,application_status:"interview",candidate_name:"Example Name",title:"Developer"}]:[]};
  if(sql.includes("FROM screenings WHERE"))return {rows:[{id:9,total_awarded:10,total_max:20,summary:"Python experience",anonymised_text:"Developed Python scripts",skills:["Python"]}]};
  if(sql.includes("FROM rubric_criteria c LEFT JOIN"))return {rows:criteria};
  return {rows:[],rowCount:1};
};
test("fallback questions distinguish verified claims from CV gaps, including experience",()=>{
  const c=criteria.map(x=>({...x,evidenceStatus:x.evidence_status}));
  const questions=fallbackCandidateQuestions(c);assert.ok(validateCandidateQuestions(questions,c));
  assert.deepEqual(questions.map(q=>q.kind),["claim","gap","experience"]);
  assert.match(questions[0].question,/Python/);assert.match(questions[1].question,/Docker/);
});
test("candidate-specific AI prompt contains verified claims and gaps, not candidate identity",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>contextRows(sql,args));
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const body=JSON.parse(options.body),prompt=JSON.parse(body.messages[1].content);
    assert.equal(prompt.criteria[0].evidence,"Developed Python scripts");
    assert.equal(prompt.criteria[1].evidenceStatus,"not_found");
    assert.doesNotMatch(body.messages[1].content,/Example Name|hidden@example.com/);
    return new Response(JSON.stringify({message:{content:JSON.stringify({questions:[
      {criterionId:1,kind:"claim",question:"How did you organise and test the scripts?",cvQuote:"Developed Python scripts",assessmentCriterionId:null},
      {criterionId:2,kind:"gap",question:"How would you package the scripts in a Docker image?",cvQuote:"Developed Python scripts",assessmentCriterionId:null},
      {criterionId:1,kind:"experience",question:"Describe how you validated your Python scripts.",cvQuote:"Developed Python scripts",assessmentCriterionId:null}
    ]})}}),{status:200});
  });
  const res=response();await generateCandidateQuestions({params:{id:"4"},user:{id:7}},res);
  assert.equal(res.data.questions.length,3);assert.match(res.data.engine,/^Ollama \([^)]*\)$/);assert.equal(res.data.questions[0].cvQuote,"Developed Python scripts");assert.equal(res.data.questions[1].contextQuote,"Developed Python scripts");
});
test("another interviewer cannot generate or approve an assigned question pack",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>contextRows(sql,args));
  t.mock.method(pool,"connect",async()=>({query:async(sql,args)=>contextRows(sql,args),release(){}}));
  const a=response(),b=response();await generateCandidateQuestions({params:{id:"4"},user:{id:8}},a);
  await approveCandidateQuestions({params:{id:"4"},user:{id:8},body:{questions:[]}},b);
  assert.equal(a.code,403);assert.equal(b.code,403);
});
test("assigned interviewer approval persists candidate-specific questions, not a job-wide pack",async t=>{
  const calls=[];t.mock.method(pool,"query",async(sql,args)=>{calls.push([sql,args]);return contextRows(sql,args)});
  t.mock.method(pool,"connect",async()=>({query:async(sql,args)=>{calls.push([sql,args]);return contextRows(sql,args)},release(){}}));
  const questions=fallbackCandidateQuestions(criteria.map(c=>({...c,evidenceStatus:c.evidence_status})));
  const res=response();await approveCandidateQuestions({params:{id:"4"},user:{id:7},body:candidateQuestionsSchema.parse({questions})},res);
  assert.equal(res.code,200);assert.equal(res.data.questions.length,3);
  const save=calls.find(([sql])=>sql.includes("INSERT INTO interview_candidate_questions"));
  assert.equal(save[1][0],4);assert.equal(save[1][2],7);
});
test("HR is forbidden from candidate question generation and approval endpoints",async()=>{
  const server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  const token=jwt.sign({id:1,role:"hr"},config.jwtSecret);
  try {
    for(const [method,path] of [["POST","questions/generate"],["PUT","questions"]]){
      const res=await fetch(`http://127.0.0.1:${server.address().port}/api/interviews/4/${path}`,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:"{}"});
      assert.equal(res.status,403);
    }
  }finally{await new Promise(resolve=>server.close(resolve))}
});
test("invalid AI question pack falls back to evidence-based gap, claim and experience questions",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>contextRows(sql,args));
  t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({message:{content:JSON.stringify({questions:[{criterionId:99,kind:"claim",question:"Unsupported task"}]})}}),{status:200}));
  const res=response();await generateCandidateQuestions({params:{id:"4"},user:{id:7}},res);
  assert.deepEqual(res.data.questions.map(q=>q.kind),["claim","gap","experience"]);assert.match(res.data.engine,/fallback/);
});
test("question generation cannot proceed without screening for the assigned rubric",async t=>{
  t.mock.method(pool,"query",async(sql,args)=>sql.includes("FROM screenings WHERE")?{rows:[]}:contextRows(sql,args));
  const res=response();await generateCandidateQuestions({params:{id:"4"},user:{id:7}},res);
  assert.equal(res.code,409);
});
test("HR cannot reject a candidate after the interview",async t=>{
  const {updateStatus}=await import("../src/controllers/applicationController.js");
  t.mock.method(pool,"query",async()=>({rows:[{id:42,app_code:"APP-042",status:"interview"}]}));
  const res=response();await updateStatus({params:{id:"APP-042"},user:{id:2,role:"hr"},body:{status:"rejected",reason:"Test"}},res);
  assert.equal(res.code,403);
});

test("new private code is easy to type and accepts lowercase or omitted separators; old codes still work",()=>{
  const code=makeTrackingCode();
  assert.match(code,/^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){2}$/);
  assert.equal(trackingHash(code),trackingHash(code.replaceAll("-","").toLowerCase()));
  assert.equal(trackingHash(code),trackingHash(code.replaceAll("-"," ")));
  assert.equal(trackingSchema.safeParse({candidateCode:row.candidate_code,trackingCode:code.toLowerCase()}).success,true);
  assert.equal(trackingSchema.safeParse({candidateCode:row.candidate_code,trackingCode:privateCode}).success,true);
  assert.equal(trackingSchema.safeParse({candidateCode:row.candidate_code,trackingCode:"123456"}).success,false);
});

test("long candidate question packs can be generated and approved without size-based fallback", async t => {
  const questions = [
    {criterionId:1, kind:"claim", cvQuote:"Developed Python scripts", question:"Describe how Python generators work. " + "Explain how you would validate an example against its requirements. ".repeat(10)},
    {criterionId:1, kind:"experience", cvQuote:"Developed Python scripts", question:"Describe a project in which you used Python and how you checked the results."},
    ...Array.from({length:31}, (_, i) => ({criterionId:2, kind:"gap", question:`For Docker scenario ${i+1}, explain how you would build and validate a container.`}))
  ];
  assert.ok(questions.length > 30);
  assert.ok(questions[0].question.length > 500);
  t.mock.method(pool, "query", async (sql,args) => contextRows(sql,args));
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({message:{content:JSON.stringify({questions})}}), {status:200}));
  const generated = response();
  await generateCandidateQuestions({params:{id:"4"}, user:{id:7}}, generated);
  assert.match(generated.data.engine, /^Ollama \([^)]*\)$/);
  assert.equal(generated.data.questions.length, questions.length);
  assert.ok(generated.data.questions[0].question.length > 500);
  t.mock.method(pool,"connect",async()=>({query:async(sql,args)=>contextRows(sql,args),release(){}}));
  const approved = response();
  await approveCandidateQuestions({params:{id:"4"}, user:{id:7}, body:candidateQuestionsSchema.parse({questions:generated.data.questions})}, approved);
  assert.equal(approved.code, 200);
  assert.equal(approved.data.questions.length, questions.length);
});
