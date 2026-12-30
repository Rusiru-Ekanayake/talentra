import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {pool} from "../src/db/pool.js";
import {config} from "../src/config/env.js";
import {app} from "../src/app.js";
import {hasExactCriteria} from "../src/services/ai/criterionValidation.js";
import {runScreeningBatch} from "../src/services/batchScreening.js";
import {toStaffApplication} from "../src/controllers/applicationController.js";
import {submitScorecard,scorecardSchema,feedbackSummary,suggestSkills} from "../src/controllers/interviewController.js";
import {createApplication,listApplications,updateStatus} from "../src/controllers/applicationController.js";
import {login} from "../src/controllers/authController.js";

const response=()=>({code:200,data:null,status(n){this.code=n;return this},json(value){this.data=value;return this},end(){return this}});
const fixture={id:17,app_code:"APP-T17",candidate_code:"CAND-TEST-17",candidate_user_id:7,job_id:"test-job",cv_text:"Private person name test@example.com",cv_file_path:"/not-a-real-file",status:"shortlisted",applied_at:new Date("2026-12-01")};
const rubricRows=[{rubric_id:2,job_id:"test-job",version:"v1.0",is_published:true,created_at:new Date(),title:"Developer",department:"IT",criterion_id:10,name:"JavaScript",description:"Write software",max_points:10}];
const auditSql=(sql)=>sql.includes("INSERT INTO audit_logs");
function mockQuery(t,fn){t.mock.method(pool,"query",async(sql,params)=>auditSql(sql)?{rows:[],rowCount:1}:fn(sql,params))}
function mockOllama(t,value){t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({message:{content:JSON.stringify(value)}}),{status:200,headers:{"Content-Type":"application/json"}}))}
test("valid sign-in returns HR role; invalid password is rejected",async t=>{
  const password_hash=await bcrypt.hash("test-password",4);
  mockQuery(t,()=>({rows:[{id:1,username:"test.hr",full_name:"Test Recruiter",role:"hr",password_hash}]}));
  const good=response(); await login({body:{username:"test.hr",password:"test-password"}},good);
  assert.equal(good.data.user.role,"hr");assert.ok(good.data.token);
  const bad=response(); await login({body:{username:"test.hr",password:"wrong"}},bad);assert.equal(bad.code,401);
});
test("Express rejects candidate access to HR interview preparation",async()=>{
  const server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  try {
    const token=jwt.sign({id:7,role:"candidate"},config.jwtSecret);
    const res=await fetch(`http://127.0.0.1:${server.address().port}/api/interviews/jobs/test-job/skills`,{method:"POST",headers:{Authorization:"Bearer "+token}});
    assert.equal(res.status,403);
  } finally {await new Promise(resolve=>server.close(resolve))}
});
test("application without a readable PDF is rejected",async()=>{
  const res=response();await createApplication({body:{jobId:"test-job",cvText:"pretended CV text".repeat(10)}},res);
  assert.equal(res.code,400);
});
test("duplicate PDF application is rejected before insert",async t=>{
  mockQuery(t,(sql)=>({rows:sql.includes("SELECT id FROM jobs")?[{id:"test-job"}]:[{id:17}]}));
  const res=response();await createApplication({body:{jobId:"test-job"},user:{id:7},cvUpload:{text:"Synthetic applicant CV evidence for testing with no personal data."}},res);
  assert.equal(res.code,409);
});
test("blind staff object never returns raw CV text or contact details",()=>{
  const result=toStaffApplication(fixture,{anonymised_text:"Software work test@example.com",total_awarded:2},[]);
  assert.equal(Object.hasOwn(result,"cvText"),false);
  assert.doesNotMatch(JSON.stringify(result),/test@example\.com|Private person name/);
  assert.equal(result.candidateCode,"CAND-TEST-17");
});
test("AI criterion response must match rubric exactly",()=>{
  const criteria=[{id:1},{id:2}];
  assert.equal(hasExactCriteria(criteria,[{criterionId:1},{criterionId:2}]),true);
  assert.equal(hasExactCriteria(criteria,[{criterionId:1},{criterionId:1},{criterionId:2}]),false);
  assert.equal(hasExactCriteria(criteria,[{criterionId:1},{criterionId:3}]),false);
});
test("batch screening continues after failure and ranks successful results",async()=>{
  const result=await runScreeningBatch([{candidate_code:"A"},{candidate_code:"B"},{candidate_code:"C"}],async a=>{
    if(a.candidate_code==="B")throw new Error("test");return {id:a.candidate_code,aiScore:a.candidate_code==="C"?90:30};
  });
  assert.deepEqual(result.results.map(r=>r.id),["C","A"]);assert.equal(result.failures[0].candidateCode,"B");
});
test("HR cannot perform an invalid pipeline stage move",async t=>{
  mockQuery(t,()=>({rows:[{...fixture,status:"applied"}]}));
  const res=response();await updateStatus({params:{id:fixture.app_code},user:{role:"hr",id:1},body:{status:"hired",reason:""}},res);
  assert.equal(res.code,409);
});
test("candidate list includes only their own approved updates",async t=>{
  mockQuery(t,(sql,params)=>{
    if(sql.includes("FROM applications")){assert.deepEqual(params,[7]);return {rows:[{...fixture,username:"test.candidate"}]}}
    assert.deepEqual(params,[[17]]);return {rows:[{application_id:17,message:"Your application has been shortlisted.",sent_at:new Date()}]}
  });
  const res=response();await listApplications({user:{role:"candidate",id:7}},res);
  assert.equal(res.data.length,1);assert.equal(res.data[0].updates.length,1);assert.equal(Object.hasOwn(res.data[0],"cvText"),false);
});
test("skill extraction groups a valid simulated Ollama response",async t=>{
  mockQuery(t,()=>({rows:[{title:"Developer",description:"JavaScript required; Docker desirable"}]}));mockOllama(t,{essential:["JavaScript"],desirable:["Docker"]});
  const res=response();await suggestSkills({params:{jobId:"test-job"}},res);
  assert.deepEqual(res.data.essential,["JavaScript"]);assert.deepEqual(res.data.desirable,["Docker"]);
});
test("scorecard stores ratings within rubric limits and completes interview",async t=>{
  const calls=[];t.mock.method(pool,"connect",async()=>({query:async(sql,params)=>{
    calls.push([sql,params]);
    if(sql.startsWith("SELECT i.*,a.status"))return {rows:[{id:1,interviewer_id:3,status:"scheduled",rubric_id:2,interview_rubric_id:5,application_id:17,application_status:"interview"}]};
    if(sql.startsWith("SELECT * FROM interview_candidate_questions"))return {rows:[{interview_id:1,revision:1,assessment_rubric_id:5,screening_id:9,questions:[{questionId:1,assessmentCriterionId:10,maxPoints:10}]}]};
    if(sql.includes("FROM interview_rubric_criteria"))return {rows:[{id:10,name:"JavaScript",maxPoints:10}]};
    if(sql.includes("FROM screenings WHERE"))return {rows:[{id:9,total_awarded:8,total_max:10,skills:[]}]};
    if(sql.includes("FROM rubric_criteria c LEFT JOIN"))return {rows:[{id:2,name:"JavaScript",description:"Must-have",max_points:10}]};
    return {rows:[]};
  },release(){}}));mockQuery(t,()=>({rows:[]}));
  const res=response();await submitScorecard({params:{id:"1"},user:{id:3},body:scorecardSchema.parse({rubricId:5,questionRevision:1,draftRevision:0,questionRatings:[{questionId:1,points:8,notes:"Clear example"}],criterionObservations:[{criterionId:10,notes:"Good reasoning"}],feedback:{strengths:"Example",improvements:"Testing",technical:"Correct answer",overall:"Clear example",recommendation:"yes"}})},res);
  assert.equal(res.code,201);assert.ok(calls.some(([sql])=>sql.startsWith("INSERT INTO scorecards")));assert.ok(calls.some(([sql])=>sql.startsWith("UPDATE interviews")));assert.ok(calls.some(([sql])=>sql.includes("decision_pending")));assert.ok(calls.some(([sql])=>sql.includes("INSERT INTO notifications")));assert.ok(calls.some(([sql,params])=>sql.includes("FROM interview_rubric_criteria")&&params[0]===5));
});
test("scorecard rejects unassigned interviewer",async t=>{
  t.mock.method(pool,"connect",async()=>({query:async(sql)=>({rows:sql.startsWith("SELECT i.*,a.status")?[{interviewer_id:3}]:[]}),release(){}}));
  const res=response();await submitScorecard({params:{id:"1"},user:{id:4},body:{}},res);assert.equal(res.code,403);
});
test("feedback summary is unavailable without a submitted scorecard",async t=>{
  mockQuery(t,()=>({rows:[]}));const res=response();await feedbackSummary({params:{id:"1"}},res);assert.equal(res.code,404);
});

test("open vacancies are listed and closing a vacancy updates its status",async t=>{
  const {listJobs,closeJob}=await import("../src/controllers/jobController.js");
  mockQuery(t,(sql,params)=>{
    if(sql.startsWith("SELECT * FROM jobs")) {assert.match(sql,/status = 'open'/);return {rows:[{id:"test-job",title:"Developer",created_at:new Date()}]}}
    assert.match(sql,/SET status='closed'/);assert.deepEqual(params,["test-job"]);return {rowCount:1}
  });
  const list=response();await listJobs({},list);assert.equal(list.data[0].title,"Developer");
  const close=response();await closeJob({params:{id:"test-job"},user:{id:1}},close);assert.equal(close.code,204);
});
test("rubric publication creates a new version",async t=>{
  const {publishRubric}=await import("../src/controllers/rubricController.js");
  const calls=[];t.mock.method(pool,"connect",async()=>({query:async(sql,params)=>{
    calls.push([sql,params]);if(sql.startsWith("SELECT id, version"))return {rows:[{id:2,version:"v1.0"}]};
    if(sql.startsWith("INSERT INTO rubrics"))return {rows:[{id:3}]};return {rows:[]}
  },release(){}}));
  mockQuery(t,()=>({rows:[{...rubricRows[0],rubric_id:3,version:"v1.1"}]}));
  const res=response();await publishRubric({params:{jobId:"test-job"},user:{id:1},body:{criteria:[{name:"JavaScript",description:"Essential",maxPoints:100}]}},res);
  assert.equal(res.data.version,"v1.1");assert.equal(calls.find(([sql])=>sql.startsWith("INSERT INTO rubrics"))[1][1],"v1.1");
});
test("HR override checks the maximum mark and updates total",async t=>{
  const {overrideCriterion}=await import("../src/controllers/screeningController.js");
  const calls=[];mockQuery(t,(sql,params)=>{
    calls.push([sql,params]);if(sql.includes("FROM applications a WHERE app_code"))return {rows:[fixture]};
    if(sql.includes("SELECT sc.*"))return {rows:[{id:100,max_points:10,screening_id:20,criterion_id:10,awarded:4}]};
    return {rows:[]};
  });
  const bad=response();await overrideCriterion({params:{id:fixture.app_code,criterionId:10},user:{id:1},body:{points:11,reason:"Review"}},bad);assert.equal(bad.code,400);
  const ok=response();await overrideCriterion({params:{id:fixture.app_code,criterionId:10},user:{id:1},body:{points:8,reason:"Evidence confirmed"}},ok);
  assert.ok(calls.some(([sql,params])=>sql.startsWith("UPDATE screening_criteria")&&params[1]===8));
  assert.ok(calls.some(([sql])=>sql.startsWith("UPDATE screenings")));
});
test("API health responds when simulated database is available",async t=>{
  mockQuery(t,()=>({rows:[{ok:1}]}));const server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  try{
    const res=await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(res.status,200);assert.equal((await res.json()).database,"connected");
  }finally{await new Promise(resolve=>server.close(resolve))}
});
test("feedback summary uses saved scorecard and labels simulated AI engine",async t=>{
  mockQuery(t,(sql)=>({rows:sql.includes("FROM scorecards")?[{ratings:[{criterionId:10,points:8}],comments:"Clear example",recommendation:"yes",rubric_id:2}]:[{id:10,name:"JavaScript",max_points:10}]}));
  mockOllama(t,{summary:"JavaScript: 8/10. Clear example."});
  const res=response();await feedbackSummary({params:{id:"1"}},res);
  assert.equal(res.data.source.ratings[0].points,8);assert.match(res.data.summary,/8\/10/);assert.match(res.data.engine,/Ollama/);
});
test("shortlist for interview assigns an interviewer and records the decision and notification in one transaction",async t=>{
  const calls=[];
  t.mock.method(pool,"connect",async()=>({query:async(sql,params)=>{
    calls.push([sql,params]);
    if(sql.startsWith("SELECT * FROM applications"))return {rows:[fixture]};
    if(sql.startsWith("SELECT id,status,interviewer_id FROM interviews"))return {rows:[]};
    if(sql.startsWith("SELECT rubric_id FROM screenings"))return {rows:[{rubric_id:2}]};
    if(sql.startsWith("SELECT id,title FROM jobs"))return {rows:[{id:"test-job",title:"Developer"}]};
    if(sql.includes("SELECT u.id FROM users"))return {rows:[{id:3}]};
    if(sql.startsWith("SELECT id FROM interview_rubrics"))return {rows:[]};
    if(sql.startsWith("SELECT id,created_by FROM rubrics"))return {rows:[{id:2,created_by:1}]};
    if(sql.startsWith("INSERT INTO interview_rubrics"))return {rows:[{id:5}]};
    if(sql.includes("INSERT INTO interviews"))return {rows:[{id:6}]};
    return {rows:[],rowCount:1};
  },release(){}}));
  mockQuery(t,(sql)=>({rows:sql.includes("FROM applications a WHERE app_code")?[{...fixture,status:"interview",has_interview:true}]:[]}));
  const res=response();await updateStatus({params:{id:fixture.app_code},user:{id:1,role:"hr"},body:{status:"interview",reason:"Interview approved"}},res);
  assert.equal(res.data.status,"interview");
  assert.equal(res.data.hasInterview,true);
  assert.deepEqual(calls.find(([sql])=>sql.includes("INSERT INTO interviews"))[1],[17,3,2,5]);
  assert.ok(calls.some(([sql])=>sql.includes("SET status='interview'")));
  assert.ok(calls.some(([sql])=>sql.startsWith("INSERT INTO notifications")));
  assert.ok(calls.some(([sql])=>sql==="COMMIT"));
  assert.ok(calls.some(([sql])=>sql.includes("INSERT INTO interview_rubrics")&&sql.includes("source_cv_rubric_id")));
  assert.ok(calls.some(([sql])=>sql.includes("INSERT INTO interview_rubric_criteria")&&sql.includes("FROM rubric_criteria")));
});
test("shortlist refuses duplicate handoff or an unscreened candidate",async t=>{
  const {shortlistAndHandoff}=await import("../src/services/interviewHandoff.js");
  let existing=true;
  t.mock.method(pool,"connect",async()=>({query:async(sql)=>{
    if(sql.startsWith("SELECT * FROM applications"))return {rows:[{...fixture,status:"interview"}]};
    if(sql.startsWith("SELECT id,status,interviewer_id"))return {rows:existing?[{id:4,status:"scheduled"}]:[]};
    return {rows:[]};
  },release(){}}));
  const duplicate=await shortlistAndHandoff(fixture.app_code,1,"");
  assert.equal(duplicate.status,409);assert.match(duplicate.error,/already/);
  existing=false;const unscreened=await shortlistAndHandoff(fixture.app_code,1,"");
  assert.equal(unscreened.status,409);assert.match(unscreened.error,/Screen the CV/);
});
test("interviewers cannot publish an independent rubric or change the HR rubric",async t=>{
  const {publishInterviewRubric}=await import("../src/controllers/interviewRubricController.js");
  t.mock.method(pool,"connect",async()=>{throw Error("Retired endpoint must not write to the database");});
  const res=response();await publishInterviewRubric({params:{jobId:"test-job"},user:{id:3,role:"interviewer"},body:{criteria:[{name:"Technical exercise",description:"Solve a job task",maxPoints:100}]}},res);
  assert.equal(res.code,403);assert.match(res.data.error,/HR-approved/);
});
test("manager cannot decide before interview scorecard is submitted",async t=>{
  mockQuery(t,sql=>({rows:sql.includes("FROM applications a WHERE app_code")?[{...fixture,status:"interview"}]:[]}));
  const res=response();await updateStatus({params:{id:fixture.app_code},user:{id:4,role:"hiring_manager"},body:{status:"offer",reason:"Test"}},res);
  assert.equal(res.code,409);assert.match(res.data.error,/scorecard/);
});
test("HR cannot open interview workspace, create interview rubrics or submit interview scorecards",async()=>{
  const server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  const token=jwt.sign({id:1,role:"hr"},config.jwtSecret);
  try {
    for(const [method,path] of [["GET",""],["PUT","/jobs/test-job/rubric"],["POST","/4/scorecard"]]){
      const res=await fetch(`http://127.0.0.1:${server.address().port}/api/interviews${path}`,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(method!=="GET"?{body:"{}"}:{})});assert.equal(res.status,403);
    }
  }finally{await new Promise(resolve=>server.close(resolve))}
});

test("HR cannot reopen a candidate rejected after interview",async t=>{
  mockQuery(t,sql=>({rows:sql.includes("FROM applications a WHERE app_code")?[{...fixture,status:"rejected",has_interview:true}]:[]}));
  const res=response();await updateStatus({params:{id:fixture.app_code},user:{id:1,role:"hr"},body:{status:"applied",reason:"Test"}},res);
  assert.equal(res.code,403);
});
test("manager can record a final decision with a completed scorecard",async t=>{
  const calls=[];mockQuery(t,sql=>({rows:sql.includes("FROM applications a WHERE app_code")?[{...fixture,status:"decision_pending",has_interview:true}]:sql.includes("FROM interviews i JOIN scorecards")?[{id:6}]:[]}));
  t.mock.method(pool,"connect",async()=>({query:async(sql,params)=>{calls.push([sql,params]);return {rows:[],rowCount:1}},release(){}}));
  const res=response();await updateStatus({params:{id:fixture.app_code},user:{id:4,role:"hiring_manager"},body:{status:"offer",reason:"Interview evidence supports offer"}},res);
  assert.equal(res.code,200);
  assert.ok(calls.some(([sql,params])=>sql.startsWith("UPDATE applications")&&params[1]==="offer"));
  assert.ok(calls.some(([sql])=>sql.startsWith("INSERT INTO notifications")));
  assert.ok(calls.some(([sql])=>sql==="COMMIT"));
});

test("skill extraction accepts more than ten skills per group without falling back", async t => {
  const essential = Array.from({length: 14}, (_, i) => `Required skill ${i + 1}`);
  const desirable = Array.from({length: 13}, (_, i) => `Desirable skill ${i + 1}`);
  essential.push("A detailed technical skill description ".repeat(5).trim());
  mockQuery(t, () => ({ rows: [{ title: "Developer", description: [...essential, ...desirable].join("; ") }] }));
  mockOllama(t, { essential, desirable });
  const res = response();
  await suggestSkills({ params: { jobId: "test-job" } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.data.essential, essential);
  assert.deepEqual(res.data.desirable, desirable);
  assert.match(res.data.engine, /Ollama/);
});

test("feedback summary accepts a valid response longer than 1200 characters", async t => {
  const summary = "Detailed feedback about the saved scorecard. ".repeat(35).trim();
  assert.ok(summary.length > 1200);
  mockQuery(t, sql => ({ rows: sql.includes("FROM scorecards")
    ? [{ratings:[{criterionId:10,points:8}],comments:"Detailed feedback",recommendation:"yes",rubric_id:2}]
    : [{id:10,name:"JavaScript",max_points:10}] }));
  mockOllama(t, {summary});
  const res = response();
  await feedbackSummary({params:{id:"1"}}, res);
  assert.equal(res.data.summary, summary);
  assert.match(res.data.engine, /Ollama/);
});

test("staff application reports the hiring date separately from the application date", () => {
  const hired = toStaffApplication({...fixture, status:"hired", status_updated_at:new Date("2026-12-19T10:00:00Z"), applied_at:new Date("2026-11-09T10:00:00Z")}, null, []);
  assert.equal(hired.hiredAt,"2026-12-19T10:00:00.000Z");
  assert.equal(hired.appliedDate,"2026-11-09");
  assert.equal(toStaffApplication(fixture,null,[]).hiredAt,null);
});

test("IT Support job extracts grounded must-have and nice-to-have skills from the exact saved description", async t => {
  const description = `**Role Summary**
We are looking for a reliable IT Support Specialist to keep our daily operations running smoothly by troubleshooting hardware, software, and network issues for our team.

**Key Responsibilities**

- Diagnose and resolve employee technical issues via phone, email, and in person.
- Set up, configure, and maintain laptops, desktops, and office software.
- Manage user accounts, system permissions, and basic network security.

**Requirements**

- Basic knowledge of Windows, macOS, and standard office applications.
- Strong problem-solving and communication skills.
- 1+ year of help desk or IT support experience (preferred).`;
  mockQuery(t, (sql, args) => {
    assert.match(sql, /SELECT description FROM jobs/);
    assert.deepEqual(args, ["hiii-1234"]);
    return {rows:[{description, title:"hiii"}]};
  });
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.messages[1].content), {description});
    assert.match(body.messages[0].content, /preferred/);
    return new Response(JSON.stringify({message:{content:JSON.stringify({
      essential:["troubleshooting hardware","software","network issues","Windows","macOS","user accounts","system permissions","basic network security","problem-solving","communication skills","1+ year of help desk or IT support experience","Core Role Competencies","AWS","hiii"],
      desirable:[]
    })}}),{status:200});
  });
  const res = response();
  await suggestSkills({params:{jobId:"hiii-1234"}}, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.omitted, 3);
  assert.deepEqual(res.data.desirable, ["1+ year of help desk or IT support experience"]);
  assert.ok(res.data.essential.includes("Windows"));
  assert.ok(res.data.essential.includes("basic network security"));
  assert.doesNotMatch(JSON.stringify(res.data), /Core Role Competencies|AWS|hiii/);
  assert.match(res.data.engine, /Ollama/);
});

test("new vacancy has an empty rubric, never placeholder scoring criteria", async t => {
  const {createJob} = await import("../src/controllers/jobController.js");
  const calls = [];
  const job = {title:"hiii", department:"IT", location:"Colombo", type:"Full-time", description:"Windows support"};
  t.mock.method(pool, "connect", async () => ({
    query: async (sql, params) => {
      calls.push([sql,params]);
      return {rows:sql.includes("INSERT INTO jobs") ? [{...job,id:params[0],created_at:new Date()}] : []};
    },
    release(){}
  }));
  mockQuery(t, () => ({rows:[]}));
  const res = response();
  await createJob({body:job,user:{id:1}},res);
  assert.equal(res.code,201);
  assert.ok(calls.some(([sql]) => sql.includes("INSERT INTO rubrics")));
  assert.ok(!calls.some(([sql]) => sql.includes("INSERT INTO rubric_criteria")));
  assert.equal(res.data.description,job.description);
});

test("AI suggestions cannot be returned after the job description changes", async t => {
  let calls = 0;
  mockQuery(t, () => ({rows:[{description:++calls === 1 ? "Windows" : "Linux"}]}));
  mockOllama(t, {essential:["Windows"],desirable:[]});
  const res = response();
  await suggestSkills({params:{jobId:"hiii-1234"}},res);
  assert.equal(res.code,409);
});

test("AI skill endpoint requests model weights and returns a normalized rubric of exactly 100", async t => {
  mockQuery(t, () => ({rows:[{description:"Windows and macOS.\nHelp desk experience (preferred)."}]}));
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const body=JSON.parse(options.body);
    assert.match(body.messages[0].content,/total 100/);
    assert.equal(body.format.properties.essential.items.properties.weight.type,"number");
    return new Response(JSON.stringify({message:{content:JSON.stringify({
      essential:[{name:"Windows",weight:60},{name:"macOS",weight:40}],
      desirable:[{name:"help desk experience",weight:20}]
    })}}),{status:200});
  });
  const res=response();
  await suggestSkills({params:{jobId:"hiii-1234"}},res);
  assert.equal(res.code,200);
  assert.equal(res.data.totalPoints,100);
  assert.equal(res.data.defaultedWeights,0);
  assert.deepEqual(Object.fromEntries(res.data.criteria.map(c=>[c.name,c.maxPoints])),{Windows:50,macOS:33,"help desk experience":17});
});
