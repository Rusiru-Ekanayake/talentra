import test from "node:test";
import assert from "node:assert/strict";
import { feedbackRelevance, RELEVANCE_VERSION, summaryNeedsRelevanceRefresh, verifyContextualConcerns, splitFeedbackObservation } from "../src/services/feedbackRelevance.js";
import { summariseAssessment } from "../src/services/interviewFeedback.js";

test("appearance relevance check catches good face and related explicit phrases",()=>{
  for(const phrase of ["good face","GOOD FACE","bad face","very good face","nice face","good-looking candidate","face looks good","skin care","skin-care","skincare"]){
    const result=feedbackRelevance({feedback:{strengths:phrase}},"digest");
    assert.equal(result.flags.length,1,phrase);
    assert.equal(result.flags[0].originalNote,phrase);
    assert.equal(result.flags[0].matches[0].code,"appearance");
  }
});

test("appearance relevance check retains ordinary technical and interpersonal observations",()=>{
  for(const phrase of ["good knowledge","good skill","good speaking","good face-to-face communication","good face recognition model","good face detection implementation","good body of work","beautiful UI","good-looking dashboard","hardware","networking","good PostgreSQL knowledge"]){
    assert.deepEqual(feedbackRelevance({feedback:{technical:phrase}}).flags,[],phrase);
  }
});

test("earlier draft summaries containing newly flagged feedback require regeneration",()=>{
  const review=feedbackRelevance({feedback:{strengths:"good face",overall:"excellent"}},"digest");
  const old={digest:"digest",relevanceVersion:1,sections:[{heading:"Demonstrated strengths",items:[{sourceId:"feedback-strengths",quote:"good face"}]}]};
  assert.equal(summaryNeedsRelevanceRefresh(old,review),true);
  assert.equal(summaryNeedsRelevanceRefresh({...old,relevanceVersion:RELEVANCE_VERSION},review),true);
  const updated={...old,relevanceVersion:RELEVANCE_VERSION,sections:[{heading:"Overall performance",items:[{sourceId:"feedback-overall",quote:"excellent"}]}]};
  assert.equal(summaryNeedsRelevanceRefresh(updated,review),false);
});

test("good face cannot enter the AI summary, even when the model requests its source",async t=>{
  const payload={
    questionRatings:[{questionId:1,points:50,notes:"good knowledge"}],
    criterionObservations:[],
    feedback:{strengths:"good face",improvements:"hardware",technical:"networking",overall:"excellent",recommendation:"yes"}
  };
  const original=structuredClone(payload);
  const pack={questions:[{questionId:1,kind:"claim",relatedSkill:"IT support",question:"Explain troubleshooting",maxPoints:100}]};
  const criteria=[{id:1,name:"IT support",maxPoints:100}];
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const request=JSON.parse(options.body);
    const data=JSON.parse(request.messages[1].content);
    assert.ok(!data.sources.some(s=>s.id==="feedback-strengths"));
    assert.doesNotMatch(request.messages[1].content,/good face/i);
    return {ok:true,json:async()=>({message:{content:JSON.stringify({overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths",quote:"good face"}],weaknesses:[{sourceId:"feedback-improvements"}],claimVerification:[{sourceId:"question-1"}],managerObservations:[{sourceId:"feedback-technical"}]})}})};
  });
  const {summary,error}=await summariseAssessment({payload,ratings:[{criterionId:1,points:50}],total:50,maximum:100,pack,criteria});
  assert.equal(error,null);
  assert.equal(summary.relevanceVersion,RELEVANCE_VERSION);
  assert.doesNotMatch(summary.summary,/good face/i);
  assert.match(summary.summary,/excellent/);
  assert.match(summary.summary,/hardware/);
  assert.match(summary.summary,/good knowledge/);
  assert.match(summary.summary,/networking/);
  assert.deepEqual(payload,original);
});

const contextualPayload=()=>{
  return {
    questionRatings:[{questionId:1,points:50,notes:"Understood the troubleshooting procedure."}],
    criterionObservations:[],
    feedback:{strengths:"Would look good representing the company.",improvements:"Hardware diagnostics",technical:"Good face recognition implementation",overall:"Demonstrated basic knowledge.",recommendation:"yes"}
  };
};
const contextualPack={questions:[{questionId:1,kind:"claim",relatedSkill:"IT support",question:"Explain troubleshooting",maxPoints:100}]};
const contextualCriteria=[{id:1,name:"IT support",maxPoints:100}];
const contextualArgs=(payload,relevance=null,digest="digest")=>({payload,ratings:[{criterionId:1,points:50}],total:50,maximum:100,pack:contextualPack,criteria:contextualCriteria,digest,relevance});

test("model contextual flags must reference real source IDs, retain valid concerns and reject fabricated categories",()=>{
  const sources=[{id:"feedback-strengths",text:"Would look good representing the company."},{id:"feedback-overall",text:"Demonstrated basic knowledge."}];
  const result=verifyContextualConcerns([{sourceId:"feedback-strengths",category:"appearance"},{sourceId:"fake-id",category:"appearance"},{sourceId:"feedback-strengths",category:"appearance"},{sourceId:"feedback-overall",category:"invented"}],sources);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.concerns,[{sourceId:"feedback-strengths",category:"appearance"},{sourceId:"feedback-overall",category:"uncategorised"}]);
  assert.deepEqual(verifyContextualConcerns(undefined,sources),{status:"unavailable",concerns:[]});
  assert.deepEqual(verifyContextualConcerns([],sources),{status:"checked",concerns:[]});
});

test("contextual detection catches unfamiliar wording, and backend prevents Qwen's conflicting inclusion in summary",async t=>{
  const payload=contextualPayload(),original=structuredClone(payload);
  assert.equal(feedbackRelevance(payload,"digest").flags.length,0);
  let calls=0;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    calls++;
    const sent=JSON.parse(options.body);
    const data=JSON.parse(sent.messages[1].content);
    assert.equal(data.sources.find(s=>s.id==="feedback-strengths").text,payload.feedback.strengths);
    assert.ok(sent.format.required.includes("potentialConcerns"));
    assert.ok(sent.format.properties.potentialConcerns.items.properties.sourceId.enum.includes("feedback-strengths"));
    const result={potentialConcerns:[{sourceId:"feedback-strengths",category:"appearance"}],overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths"},{sourceId:"feedback-technical"}],weaknesses:[{sourceId:"feedback-improvements"}]};
    return {ok:true,json:async()=>({message:{content:JSON.stringify(result)}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(calls,1);assert.equal(error,null);assert.equal(relevance.contextualStatus,"checked");
  assert.equal(relevance.flags[0].originalNote,payload.feedback.strengths);
  assert.equal(relevance.flags[0].matches[0].method,"ai");
  assert.doesNotMatch(summary.summary,/look good representing/i);
  assert.match(summary.summary,/Good face recognition implementation/);
  assert.match(summary.summary,/Hardware diagnostics/);
  assert.deepEqual(payload,original);
  assert.deepEqual(feedbackRelevance(payload,"digest",relevance),relevance);
});

test("contextual findings remain available even when there is no summary to generate",async t=>{
  const payload={questionRatings:[],criterionObservations:[],feedback:{strengths:"Would look good representing the company.",improvements:"",technical:"",overall:""}};
  t.mock.method(globalThis,"fetch",async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({potentialConcerns:[{sourceId:"feedback-strengths",category:"appearance"}],strengths:[{sourceId:"feedback-strengths"}]})}})}));
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(summary,null);assert.equal(error,"no_relevant_observations");
  assert.equal(relevance.contextualStatus,"checked");assert.equal(relevance.flags.length,1);
});

test("rule-based fallback reports the AI contextual check as unavailable and preserves known flags",async t=>{
  const payload=contextualPayload();payload.feedback.improvements="skin care";
  const prior=feedbackRelevance(payload,"digest",null,{status:"checked",concerns:[{sourceId:"feedback-strengths",category:"appearance"}]});
  t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("fetch failed");});
  const result=await summariseAssessment(contextualArgs(payload,prior));
  assert.equal(result.summary,null);assert.equal(result.error,"connection");
  assert.equal(result.relevance.contextualStatus,"unavailable");
  assert.deepEqual(result.relevance.flags.map(f=>f.sourceId),["feedback-strengths","feedback-improvements"]);
  assert.equal(result.relevance.flags[0].matches[0].method,"ai");
  assert.equal(result.relevance.flags[1].matches[0].method,"rule");
});

test("old summaries cannot silently bypass the upgraded contextual check",()=>{
  const review=feedbackRelevance(contextualPayload(),"digest");
  assert.equal(summaryNeedsRelevanceRefresh({relevanceVersion:2,sections:[]},review),true);
  assert.equal(summaryNeedsRelevanceRefresh({relevanceVersion:RELEVANCE_VERSION,sections:[]},review),false);
});


test("independent lines, comma-separated items and sentences get distinct IDs without rewriting their text",()=>{
  const id="feedback-strengths";
  for(const note of ["good communication\nbetter face","good communication, better face","good communication; better face","good communication. better face"]){
    const parts=splitFeedbackObservation(id,note);
    assert.equal(parts.length,2,note);
    assert.deepEqual(parts.map(p=>p.sourceId),[id+":1",id+":2"]);
    assert.equal(parts[1].text,"better face");
  }
  const dependent="Good communication, because of their appearance";
  assert.equal(splitFeedbackObservation(id,dependent).length,1);
  assert.equal(splitFeedbackObservation(id,dependent)[0].text,dependent);
});

test("rule matching excludes only the flagged fragment and preserves legitimate neighbouring notes",async t=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication, nice face";
  const original=structuredClone(payload);
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    assert.doesNotMatch(sent.messages[1].content,/nice face/i);
    assert.match(sent.messages[1].content,/good communication/i);
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[],strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}]
    })}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(error,null);
  assert.deepEqual(relevance.flags.map(f=>f.originalNote),["nice face"]);
  assert.match(summary.summary,/good communication/);assert.doesNotMatch(summary.summary,/nice face/);
  assert.deepEqual(payload,original);
});

test("the demo mixed note retains good communication while AI flags only better face",async t=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nbetter face";
  const original=structuredClone(payload);
  let calls=0;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    calls++;
    const request=JSON.parse(options.body);
    const sources=JSON.parse(request.messages[1].content).sources.filter(s=>s.id.startsWith("feedback-strengths"));
    assert.deepEqual(sources.map(s=>[s.id,s.text]),[["feedback-strengths:1","good communication"],["feedback-strengths:2","better face"]]);
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[{sourceId:"feedback-strengths:2",category:"appearance"},{sourceId:"feedback-strengths:2",category:"personal_characteristic"}],
      strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}]
    })}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(calls,1);assert.equal(error,null);
  assert.deepEqual(relevance.flags.map(f=>[f.sourceId,f.originalNote]),[["feedback-strengths:2","better face"]]);
  assert.equal(relevance.flags[0].matches.length,2);
  assert.deepEqual(summary.sections[1].items,[{sourceId:"feedback-strengths:1",quote:"good communication"}]);
  assert.deepEqual(payload,original);
  assert.equal(summaryNeedsRelevanceRefresh(summary,relevance),false);
  assert.deepEqual(feedbackRelevance(payload,"digest",relevance),relevance);
});

test("prior contextual flags survive reordering and identical duplicate observations remain consistently flagged",()=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nbetter face\nbetter face";
  let review=feedbackRelevance(payload,"digest",null,{status:"checked",concerns:[{sourceId:"feedback-strengths:2",category:"appearance"}]});
  assert.deepEqual(review.flags.map(f=>f.sourceId),["feedback-strengths:2","feedback-strengths:3"]);
  payload.feedback.strengths="better face\ngood communication";
  review=feedbackRelevance(payload,"updated",review);
  assert.deepEqual(review.flags.map(f=>[f.sourceId,f.originalNote]),[["feedback-strengths:1","better face"]]);
  assert.equal(review.contextualStatus,"not_run");
});

test("legacy whole-field concerns remain until a completed contextual check localises them",async t=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nbetter face";
  const legacy={version:3,digest:"digest",contextualStatus:"checked",flags:[{sourceId:"feedback-strengths",label:"Candidate strengths",originalNote:payload.feedback.strengths,matches:[{method:"ai",category:"appearance",code:"ai_appearance",phrases:[]}]}]};
  const pending=feedbackRelevance(payload,"digest",legacy);
  assert.equal(pending.flags[0].pendingSplit,true);
  assert.equal(pending.contextualStatus,"not_run");
  assert.equal(summaryNeedsRelevanceRefresh({relevanceVersion:3},pending),true);
  const mock=t.mock.method(globalThis,"fetch",async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({
    potentialConcerns:[],overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths:1"}]
  })}})}));
  const unlocalised=await summariseAssessment(contextualArgs(payload,pending));
  assert.equal(unlocalised.relevance.flags[0].pendingSplit,true);
  assert.doesNotMatch(unlocalised.summary.summary,/good communication|better face/);
  mock.mock.mockImplementation(async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({
    potentialConcerns:[{sourceId:"feedback-strengths:2",category:"appearance"}],strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}]
  })}})}));
  const localised=await summariseAssessment(contextualArgs(payload,pending));
  assert.deepEqual(localised.relevance.flags.map(f=>f.originalNote),["better face"]);
  assert.equal(localised.relevance.flags[0].pendingSplit,undefined);
  assert.match(localised.summary.summary,/good communication/);
  assert.doesNotMatch(localised.summary.summary,/better face/);
});
