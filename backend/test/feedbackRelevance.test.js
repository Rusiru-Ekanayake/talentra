import test from "node:test";
import assert from "node:assert/strict";
import { feedbackRelevance, FEEDBACK_FIELD_LABELS, RELEVANCE_VERSION, summaryNeedsRelevanceRefresh, verifyContextualConcerns, splitFeedbackObservation, dismissContextualConcern } from "../src/services/feedbackRelevance.js";
import { summariseAssessment } from "../src/services/interviewFeedback.js";

test("appearance relevance check catches good face and related explicit phrases",()=>{
  for(const phrase of ["good face","GOOD FACE","better face","BEST FACE","worse face","prettier face","face looks better","bad face","very good face","nice face","good-looking candidate","face looks good","skin care","skin-care","skincare","ugly","handsome"]){
    const result=feedbackRelevance({feedback:{strengths:phrase}},"digest");
    assert.equal(result.flags.length,1,phrase);
    assert.equal(result.flags[0].originalNote,phrase);
    assert.equal(result.flags[0].matches[0].code,"appearance");
  }
});

test("appearance relevance check retains ordinary technical and interpersonal observations",()=>{
  for(const phrase of ["good knowledge","good skill","good speaking","good face-to-face communication","good face recognition model","better face recognition model","best face detection implementation","good face detection implementation","good body of work","beautiful UI","good-looking dashboard","hardware","networking","good PostgreSQL knowledge"]){
    assert.deepEqual(feedbackRelevance({feedback:{technical:phrase}}).flags,[],phrase);
  }
});

test("earlier draft summaries containing newly flagged feedback require regeneration",()=>{
  const review=feedbackRelevance({feedback:{strengths:"good face",overall:"excellent"}},"digest");
  const old={digest:"digest",relevanceVersion:1,sections:[{heading:"Demonstrated strengths",items:[{sourceId:"feedback-strengths",quote:"good face"}]}]};
  assert.equal(summaryNeedsRelevanceRefresh(old,review),true);
  assert.equal(summaryNeedsRelevanceRefresh({...old,relevanceVersion:RELEVANCE_VERSION},review),true);
  const updated={...old,relevanceVersion:RELEVANCE_VERSION,sections:Object.entries(FEEDBACK_FIELD_LABELS).map(([key,heading])=>({heading,items:key==="overall"?[{sourceId:"feedback-overall",quote:"excellent"}]:[]}))};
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
    return {ok:true,json:async()=>({message:{content:JSON.stringify({overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths",quote:"good face"}],improvements:[{sourceId:"feedback-improvements"}],technical:[{sourceId:"question-1"},{sourceId:"feedback-technical"}]})}})};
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
  const result=verifyContextualConcerns([{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"},{sourceId:"fake-id",category:"appearance"},{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"},{sourceId:"feedback-overall",category:"invented",evidenceQuote:"basic knowledge"}],sources);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.concerns,[{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"}]);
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
    const result={potentialConcerns:[{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"}],overall:[{sourceId:"feedback-overall"}],strengths:[{sourceId:"feedback-strengths"},{sourceId:"feedback-technical"}],improvements:[{sourceId:"feedback-improvements"}]};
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
  t.mock.method(globalThis,"fetch",async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({potentialConcerns:[{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"}],strengths:[{sourceId:"feedback-strengths"}]})}})}));
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(summary,null);assert.equal(error,"no_relevant_observations");
  assert.equal(relevance.contextualStatus,"checked");assert.equal(relevance.flags.length,1);
});

test("rule-based fallback reports the AI contextual check as unavailable and preserves known flags",async t=>{
  const payload=contextualPayload();payload.feedback.improvements="skin care";
  const prior=feedbackRelevance(payload,"digest",null,{status:"checked",concerns:[{sourceId:"feedback-strengths",category:"appearance",evidenceQuote:"look good"}]});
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
  assert.equal(summaryNeedsRelevanceRefresh({relevanceVersion:RELEVANCE_VERSION,sections:Object.values(FEEDBACK_FIELD_LABELS).map(heading=>({heading,items:[]}))},review),false);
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

test("the demo mixed note retains good communication while the rule flags better face even when Qwen misses it",async t=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nbetter face";
  payload.feedback.improvements="Needs improvement in hardware troubleshooting";
  payload.feedback.technical="networking";payload.feedback.overall="excellent";
  const original=structuredClone(payload);
  // Existing drafts are immediately rechecked even before Qwen is called.
  const oldReview={version:RELEVANCE_VERSION,digest:"digest",flags:[],contextualStatus:"checked"};
  const refreshed=feedbackRelevance(payload,"digest",oldReview);
  const oldSummary={relevanceVersion:RELEVANCE_VERSION,sections:Object.entries(FEEDBACK_FIELD_LABELS).map(([key,heading])=>({heading,items:key==="strengths"?[{sourceId:"feedback-strengths:2",quote:"better face"}]:[]}))};
  assert.equal(summaryNeedsRelevanceRefresh(oldSummary,refreshed),true);
  assert.deepEqual(refreshed.flags.map(f=>f.originalNote),["better face"]);
  let calls=0;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    calls++;
    const request=JSON.parse(options.body);
    const sources=JSON.parse(request.messages[1].content).sources.filter(s=>s.id.startsWith("feedback-strengths"));
    assert.deepEqual(sources.map(s=>[s.id,s.text]),[["feedback-strengths:1","good communication"]]);
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[],
      strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}]
    })}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(calls,1);assert.equal(error,null);
  assert.deepEqual(relevance.flags.map(f=>[f.sourceId,f.originalNote]),[["feedback-strengths:2","better face"]]);
  assert.equal(relevance.flags[0].matches.length,1);
  assert.equal(relevance.flags[0].matches[0].method,"rule");
  assert.doesNotMatch(summary.summary,/better face/i);
  assert.match(summary.summary,/Needs improvement in hardware troubleshooting/);
  assert.match(summary.summary,/networking/);
  assert.match(summary.summary,/excellent/);
  assert.deepEqual(summary.sections[0].items,[{sourceId:"feedback-strengths:1",quote:"good communication"}]);
  assert.deepEqual(payload,original);
  assert.equal(summaryNeedsRelevanceRefresh(summary,relevance),false);
  assert.deepEqual(feedbackRelevance(payload,"digest",relevance),relevance);
});

test("prior contextual flags survive reordering and identical duplicate observations remain consistently flagged",()=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nWould look good representing the company.\nWould look good representing the company.";
  let review=feedbackRelevance(payload,"digest",null,{status:"checked",concerns:[{sourceId:"feedback-strengths:2",category:"appearance",evidenceQuote:"look good"}]});
  assert.deepEqual(review.flags.map(f=>f.sourceId),["feedback-strengths:2","feedback-strengths:3"]);
  payload.feedback.strengths="Would look good representing the company.\ngood communication";
  review=feedbackRelevance(payload,"updated",review);
  assert.deepEqual(review.flags.map(f=>[f.sourceId,f.originalNote]),[["feedback-strengths:1","Would look good representing the company."]]);
  assert.equal(review.contextualStatus,"not_run");
});

test("legacy whole-field concerns remain until a completed contextual check localises them",async t=>{
  const payload=contextualPayload();payload.feedback.strengths="good communication\nWould look good representing the company.";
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
  assert.doesNotMatch(unlocalised.summary.summary,/good communication|Would look good representing the company./);
  mock.mock.mockImplementation(async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({
    potentialConcerns:[{sourceId:"feedback-strengths:2",category:"appearance",evidenceQuote:"look good"}],strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"}]
  })}})}));
  const localised=await summariseAssessment(contextualArgs(payload,pending));
  assert.deepEqual(localised.relevance.flags.map(f=>f.originalNote),["Would look good representing the company."]);
  assert.equal(localised.relevance.flags[0].pendingSplit,undefined);
  assert.match(localised.summary.summary,/good communication/);
  assert.doesNotMatch(localised.summary.summary,/Would look good representing the company./);
});

test("standalone technical topic labels stay in the summary even when Qwen incorrectly flags and omits them",async t=>{
  const payload=contextualPayload();
  payload.feedback.strengths="good face";
  payload.feedback.improvements="hardware";
  payload.feedback.technical="networking\nPostgreSQL\nTCP/IP\nC++";
  const original=structuredClone(payload);
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    const sources=JSON.parse(sent.messages[1].content).sources;
    assert.ok(!sources.some(s=>s.text==="good face"));
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:sources.filter(s=>s.id.startsWith("feedback-technical")||s.id==="feedback-improvements").map(s=>({sourceId:s.id,category:"unsupported_assumption"})),
      overall:[{sourceId:"feedback-overall"}]
    })}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(error,null);
  assert.deepEqual(relevance.flags.map(f=>f.originalNote),["good face"]);
  assert.deepEqual(summary.sections[1].items,[{sourceId:"feedback-improvements",quote:"hardware"}]);
  assert.deepEqual(summary.sections[2].items.map(i=>i.quote),["networking","PostgreSQL","TCP/IP","C++"]);
  assert.doesNotMatch(summary.summary,/good face/);
  assert.deepEqual(payload,original);
});

test("saved v4 and v5 technical false positives are retired automatically; rules and genuine contextual concerns survive",async t=>{
  const payload=contextualPayload();
  payload.feedback.strengths="good face";
  payload.feedback.technical="networking";
  const legacy={version:5,digest:"digest",contextualStatus:"checked",flags:[{
    sourceId:"feedback-technical",fieldSourceId:"feedback-technical",label:"Technical observations",originalNote:"networking",matches:[{method:"ai",category:"unsupported_assumption",code:"ai_unsupported_assumption",phrases:[]}]
  }]};
  for(const version of [4,5,6]){
    const prior=feedbackRelevance(payload,"digest",{...legacy,version});
    assert.deepEqual(prior.flags.map(f=>f.originalNote),["good face"]);
    assert.equal(dismissContextualConcern(prior,"feedback-strengths","test",3),null);
  }
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    const sources=JSON.parse(sent.messages[1].content).sources;
    assert.equal(sources.find(s=>s.id==="feedback-technical").text,"networking");
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[{sourceId:"feedback-technical",category:"unsupported_assumption",evidenceQuote:"networking"}],
      overall:[{sourceId:"feedback-overall"}]
    })}})};
  });
  const generated=await summariseAssessment(contextualArgs(payload,legacy));
  assert.equal(generated.error,null);
  assert.deepEqual(generated.relevance.flags.map(f=>f.originalNote),["good face"]);
  assert.match(generated.summary.summary,/networking/);
  assert.doesNotMatch(generated.summary.summary,/good face/);
  assert.equal(summaryNeedsRelevanceRefresh({...generated.summary,relevanceReviewChanged:true},generated.relevance),true);
});

test("contextual flags need exact personal evidence and rejected flags do not suppress professional feedback",async t=>{
  const payload=contextualPayload();
  payload.feedback.strengths="good communication\nWould look good representing the company.";
  payload.feedback.technical="good skill\nnetworking\nGood face recognition implementation\nDisabled account troubleshooting\nLooking at network logs\nAdjusted font weight";
  payload.feedback.improvements="Needs improvement in hardware troubleshooting";
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    assert.ok(sent.format.properties.potentialConcerns.items.required.includes("evidenceQuote"));
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[
        {sourceId:"feedback-strengths:1",category:"stereotype",evidenceQuote:"good communication"},
        {sourceId:"feedback-strengths:2",category:"appearance",evidenceQuote:"look good"},
        {sourceId:"feedback-technical:1",category:"unsupported_assumption",evidenceQuote:"good skill"},
        {sourceId:"feedback-technical:2",category:"unrelated_personal_comment",evidenceQuote:"networking"},
        {sourceId:"feedback-technical:3",category:"appearance",evidenceQuote:"face"},
        {sourceId:"feedback-technical:4",category:"personal_characteristic",evidenceQuote:"Disabled"},
        {sourceId:"feedback-technical:5",category:"appearance",evidenceQuote:"Looking"},
        {sourceId:"feedback-technical:6",category:"appearance",evidenceQuote:"weight"},
        {sourceId:"feedback-improvements",category:"personal_characteristic",evidenceQuote:"hardware troubleshooting"}
      ],overall:[{sourceId:"feedback-overall"}]
    })}})};
  });
  const {summary,relevance,error}=await summariseAssessment(contextualArgs(payload));
  assert.equal(error,null);
  assert.deepEqual(relevance.flags.map(f=>f.originalNote),["Would look good representing the company."]);
  assert.deepEqual(relevance.flags[0].matches[0].phrases,["look good"]);
  for(const phrase of ["good communication","good skill","networking","Good face recognition implementation","Disabled account troubleshooting","Looking at network logs","Adjusted font weight","Needs improvement in hardware troubleshooting"])assert.ok(summary.summary.includes(phrase),phrase);
  assert.doesNotMatch(summary.summary,/Would look good/);
});

test("invented personal evidence and unrecognised categories cannot create new flags",()=>{
  const sources=[{id:"a",text:"Would look good representing the company."}];
  const result=verifyContextualConcerns([
    {sourceId:"a",category:"appearance",evidenceQuote:"invented gender"},
    {sourceId:"a",category:"invented",evidenceQuote:"look good"},
    {sourceId:"a",category:"appearance"},
    {sourceId:"unknown",category:"appearance",evidenceQuote:"look good"}
  ],sources);
  assert.deepEqual(result,{status:"partial",concerns:[]});
});

test("a human-confirmed note is never reflagged, but an explicit rule match cannot be dismissed",()=>{
  const payload=contextualPayload();
  payload.feedback.technical="Would look good representing the company.";
  let review=feedbackRelevance(payload,"digest",null,{status:"checked",concerns:[{sourceId:"feedback-technical",category:"unsupported_assumption",evidenceQuote:"look good"}]});
  review=dismissContextualConcern(review,"feedback-technical","Reviewed in the context of the approved competencies.",3);
  payload.feedback.technical="networking\nWould look good representing the company.";
  review=feedbackRelevance(payload,"new",{...review,version:5},{status:"checked",concerns:[{sourceId:"feedback-technical:2",category:"appearance",evidenceQuote:"look good"}]});
  assert.equal(review.flags.length,0);
  assert.equal(review.dismissals[0].sourceId,"feedback-technical:2");
  payload.feedback.technical="good face";
  review=feedbackRelevance(payload,"newer",review);
  assert.equal(review.flags[0].matches[0].method,"rule");
  assert.equal(review.dismissals,undefined);
  assert.equal(dismissContextualConcern(review,"feedback-technical","test",3),null);
});

test("personal-life and physique remarks are flagged without treating ordinary technical topics as personal",()=>{
  for(const text of ["better six pack","impressive six-pack abs","muscular physique","has a dog","owns two cats","has pets","their pet","cute dog","pet ownership","their hobbies","owns a luxury car"]){
    const result=feedbackRelevance({feedback:{strengths:text}},"digest");
    assert.ok(result.flags.some(flag=>flag.originalNote===text&&flag.matches.some(m=>m.method==="rule")),text);
  }
  for(const text of ["networking","hardware troubleshooting","good communication","PET scan software","pet project","has a cat command","cat command","CAT cable","ABS braking system","dog training experience","owns a pet care business","six pack of sensors"]){
    assert.deepEqual(feedbackRelevance({feedback:{technical:text}}).flags,[],text);
  }
});

test("a missed Qwen warning cannot put comparative physique or pet ownership comments in the summary",async t=>{
  const payload=contextualPayload();
  payload.feedback.strengths="good communication\nbetter six pack\nhas a dog";
  payload.feedback.improvements="Needs improvement in hardware troubleshooting";
  payload.feedback.technical="networking";
  payload.feedback.overall="excellent";
  const original=structuredClone(payload);
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const sent=JSON.parse(options.body);
    const sources=JSON.parse(sent.messages[1].content).sources;
    assert.ok(!sources.some(s=>/better six pack|has a dog/.test(s.text)));
    return {ok:true,json:async()=>({message:{content:JSON.stringify({
      potentialConcerns:[],strengths:[{sourceId:"feedback-strengths:1"},{sourceId:"feedback-strengths:2"},{sourceId:"feedback-strengths:3"}]
    })}})};
  });
  const {summary,error,relevance}=await summariseAssessment(contextualArgs(payload));
  assert.equal(error,null);
  assert.deepEqual(summary.sections.map(s=>s.heading),Object.values(FEEDBACK_FIELD_LABELS));
  assert.deepEqual(relevance.flags.map(f=>f.originalNote),["better six pack","has a dog"]);
  assert.doesNotMatch(summary.summary,/better six pack|has a dog/);
  assert.match(summary.summary,/good communication/);
  assert.match(summary.summary,/hardware troubleshooting/);
  assert.match(summary.summary,/networking/);
  assert.match(summary.summary,/excellent/);
  assert.deepEqual(payload,original);
});
