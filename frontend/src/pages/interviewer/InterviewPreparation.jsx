import React,{useState} from "react";
import { Sparkles, Plus, Trash2, ArrowRight, Pencil } from "lucide-react";
import { api } from "../../services/api";
import { Badge, Empty, Field, Overview, QuestionDetails, SecurityNotice } from "./InterviewShared.jsx";
import { autoMapQuestions, canVerifyClaim, eligible, kindLabel, questionAllocation, questionFocus, readiness, sharedRubricLabel } from "./interviewData.js";

const exclusionLabels={
  invalid_format:"Invalid question format",
  unknown_skill:"Skill ID not in the vacancy rubric",
  empty_question:"Empty question after anonymisation",
  invalid_category:"Question category does not match the CV evidence",
  invalid_evidence:"Missing or unsupported CV excerpt",
  duplicate:"Duplicate question",
  mark_budget:"Not enough marks for another question in this skill",
  missing_rubric_criterion:"Skill has no matching assessment criterion",
  outside_retry_scope:"Question not requested in the targeted retry"
};
const failureLabels={connection:"Could not connect to Ollama",timeout:"Qwen did not respond in time",ollama_http:"Ollama returned an error",invalid_response:"Qwen returned an invalid response",no_questions:"Qwen returned no questions"};
function GenerationReport({generation,discarded,skills}){
  if(!generation)return discarded>0?<div className="int-callout warning">{discarded} model question{discarded===1?" was":"s were"} excluded during validation.</div>:null;
  const names=ids=>ids.map(id=>skills.find(s=>s.id===id)?.name||`Skill ${id}`).join(", ");
  const hasTemplates=generation.templateCount>0;
  const hasDetails=discarded>0||generation.retrySkillIds?.length>0||generation.failures?.length>0||hasTemplates;
  return <section className={`int-callout ${hasTemplates?"warning":"good"} int-generation-report`}>
    <div className="int-between"><strong>{hasTemplates?"Question generation completed with templates":"AI questions generated"}</strong><Badge tone={hasTemplates?"warning":"good"}>{generation.modelCount} AI · {generation.templateCount} template{generation.templateCount===1?"":"s"}</Badge></div>
    {generation.recoveredCount>0&&<p>Recovered {generation.recoveredCount} additional AI question{generation.recoveredCount===1?"":"s"} in the targeted retry.</p>}
    {hasTemplates&&<p>Templates were used only for coverage that Qwen could not supply. Review these questions before approval.</p>}
    {hasDetails&&<details className="int-disclosure"><summary>Generation details{discarded>0?` · ${discarded} excluded`:""}</summary>
      {generation.retrySkillIds?.length>0&&<p><strong>Retried skills:</strong> {names(generation.retrySkillIds)}</p>}
      {generation.templateSkillIds?.length>0&&<p><strong>Template skills:</strong> {names(generation.templateSkillIds)}</p>}
      {Object.entries(generation.exclusions||{}).map(([reason,count])=><div key={reason} className="int-between"><span>{exclusionLabels[reason]||reason}</span><strong>{count}</strong></div>)}
      {generation.failures?.map((f,index)=><p key={index}><strong>Attempt {f.attempt}:</strong> {failureLabels[f.reason]||"Generation error"}</p>)}
      <p className="int-muted">The report describes the original generation. Exclusions do not change the HR rubric maximum.</p>
    </details>}
  </section>;
}

export default function InterviewPreparation({interview,busy,run,load,navigate}){
  const [draft,setDraft]=useState(null);
  const [engine,setEngine]=useState("");
  const [discarded,setDiscarded]=useState(0);
  const [generation,setGeneration]=useState(null);
  const [basis,setBasis]=useState(null);
  const skills=interview.cv_context?.skills||[];
  const criteria=interview.criteria||[];
  const shared=!!interview.shared_rubric;
  const currentBasis=()=>({expectedRevision:interview.question_revision??0,expectedRubricId:interview.interview_rubric_id??null,expectedScreeningId:interview.cv_context?.screeningId});
  const startEdit=()=>{setDraft(autoMapQuestions(interview.questions.map(q=>{const skill=skills.find(s=>s.id===q.criterionId);const invalidClaim=q.kind!=="gap"&&!canVerifyClaim(skill);const invalidGap=q.kind==="gap"&&canVerifyClaim(skill)&&!skill.insufficient;return {...q,...(invalidClaim?{kind:"gap",cvQuote:""}:invalidGap?{kind:"claim",cvQuote:skill.evidence}:{}),assessmentCriterionId:interview.mapped_rubric_id===interview.interview_rubric_id?q.assessmentCriterionId??null:null};}),criteria));setBasis(currentBasis());setEngine("Interviewer-edited question set");setDiscarded(0);setGeneration(null);};
  const add=()=>{const first=skills.find(s=>!(draft||[]).some(q=>q.criterionId===s.id))||skills[0];if(!first)return;setDraft(old=>[...(old||[]),{criterionId:first.id,kind:canVerifyClaim(first)?"claim":"gap",question:"",cvQuote:canVerifyClaim(first)?first.evidence:"",assessmentCriterionId:null}]);if(!draft){setBasis(currentBasis());setEngine("");setDiscarded(0);setGeneration(null);}};
  const update=(index,patch)=>setDraft(old=>old.map((q,n)=>n===index?{...q,...patch,generationSource:q.generationSource?"edited":undefined}:q));
  const allocation=draft?questionAllocation(draft,criteria):null;
  const canEdit=eligible(interview)&&!!skills.length&&!!criteria.length;
  const generate=()=>run(async()=>{const result=await api.generateCandidateQuestions(interview.id);setDraft(result.questions);setEngine(result.engine);setDiscarded(result.discarded||0);setGeneration(result.generation||null);setBasis({expectedRevision:result.expectedRevision,expectedRubricId:result.expectedRubricId,expectedScreeningId:result.expectedScreeningId});});
  return <div className="int-section">
    <Overview interview={interview}><Badge tone={readiness(interview)==="Ready for Interview"?"good":"neutral"}>{readiness(interview)==="Completed Interviews"?"Completed":readiness(interview)}</Badge></Overview>
    <SecurityNotice interview={interview}/>
    <button className="int-secondary int-fit" onClick={()=>navigate("int-interviews")}>View CV evidence <ArrowRight size={14}/></button>
    <div className="int-card int-section">
      <div className="int-card-heading"><div><h3>Interview questions</h3><p>Questions grounded in this candidate’s own CV, checked against vacancy skills and automatically associated with the original HR rubric.</p></div>{interview.questions_approved_at&&<Badge tone={interview.questions_mapped?"good":"warning"}>{interview.questions_mapped?"Approved":"Review required"}</Badge>}</div>
      {!criteria.length&&!interview.scorecard&&<div className="int-callout warning"><div><strong>HR rubric unavailable</strong><p>Ask HR to review the candidate’s screening and assignment.</p></div></div>}
      {shared&&<div className="int-callout"><div><strong>HR-approved rubric · {sharedRubricLabel(interview)}</strong><p>Questions automatically use each skill’s original maximum marks. The interview score is independent of the CV score.</p></div></div>}
      {!shared&&criteria.length>0&&!interview.scorecard&&<div className="int-callout warning">This in-progress assessment retains its earlier interview rubric to preserve your saved marks.</div>}
      {canEdit&&<div className="int-wrap"><button className="int-primary" disabled={busy} onClick={generate}><Sparkles size={16}/>{draft||interview.questions.length?"Regenerate questions":"Generate questions"}</button>
        {interview.questions.length>0&&!draft&&<button className="int-secondary" disabled={busy} onClick={startEdit}><Pencil size={15}/> Review / edit approved questions</button>}
        {!draft&&!interview.questions.length&&<button className="int-secondary" disabled={busy} onClick={add}><Plus size={15}/> Add custom question</button>}
      </div>}
      {draft?<><GenerationReport generation={generation} discarded={discarded} skills={skills}/><div className="int-between"><span className="int-muted">{engine||"Custom question set"} · Review relevance and comparable difficulty before approval.</span><Badge tone={allocation.valid?"good":"warning"}>{allocation.valid?"All skills covered":"Review coverage"}</Badge></div>
        {draft.map((q,index)=>{const skill=skills.find(c=>c.id===q.criterionId);const kinds=canVerifyClaim(skill)?(skill.insufficient?["claim","experience","gap"]:["claim","experience"]):["gap"];return <article key={index} className="int-question-editor">
          <div className="int-between"><div className="int-wrap"><strong>Question {index+1}</strong>{q.generationSource&&<Badge tone={q.generationSource==="template"?"warning":q.generationSource==="qwen"?"good":"neutral"}>{q.generationSource==="qwen"?"AI draft":q.generationSource==="template"?"Template draft":"Edited draft"}</Badge>}</div><button className="int-icon" aria-label={`Remove question ${index+1}`} disabled={busy} onClick={()=>setDraft(old=>old.filter((_,i)=>i!==index))}><Trash2 size={17}/></button></div>
          <Field label="Question"><textarea rows={3} value={q.question} disabled={busy} onChange={e=>update(index,{question:e.target.value})}/></Field>
          <div className="int-grid-2"><Field label="Related job skill"><select value={q.criterionId} disabled={busy} onChange={e=>{const c=skills.find(s=>s.id===Number(e.target.value));update(index,{criterionId:c.id,kind:canVerifyClaim(c)?"claim":"gap",cvQuote:canVerifyClaim(c)?c.evidence:""});}}>{skills.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Category"><select value={q.kind} disabled={busy} onChange={e=>update(index,{kind:e.target.value,cvQuote:e.target.value==="gap"?"":skill?.evidence||""})}>{kinds.map(k=><option key={k} value={k}>{kindLabel(k)}</option>)}</select></Field></div>
          <QuestionDetails question={{...q,relatedSkill:skill?.name,skillCategory:skill?.category,focus:questionFocus(skill),screeningMarks:skill?.awarded,screeningMaximum:skill?.maxPoints,reason:q.kind==="gap"?"Assess insufficiently demonstrated skills.":"Verify the candidate's claimed experience.",evidence:q.kind==="gap"?skill?.evidence:q.cvQuote||skill?.evidence,contextQuote:q.kind==="gap"?q.cvQuote:"",gap:q.kind==="gap"?"No or limited verified evidence.":""}}/>
          <div className="int-grid-2">{shared?<div className="int-allocated"><small>HR rubric criterion</small><strong>{skill?.name||"Unassigned"}</strong></div>:<Field label="Legacy interview criterion"><select disabled={busy||!criteria.length} value={q.assessmentCriterionId??""} onChange={e=>update(index,{assessmentCriterionId:e.target.value?Number(e.target.value):null})}><option value="">Not mapped</option>{criteria.map(c=><option key={c.id} value={c.id}>{c.name} ({c.maxPoints} marks)</option>)}</select></Field>}<div className="int-allocated"><small>Allocated maximum</small><strong>{allocation.questions[index]?.maxPoints??"—"}</strong></div></div>
        </article>})}
        {allocation.error&&<div className="int-callout warning">{allocation.error}</div>}
        <div className="int-soft"><strong>Shared criterion allocations</strong><p>Marks are split evenly across the questions for each skill. Every skill retains its published maximum.</p>{criteria.map(c=><div key={c.id} className="int-between"><span>{c.name}</span><strong>{allocation.questions.filter(q=>q.assessmentCriterionId===c.id).reduce((n,q)=>n+(q.maxPoints||0),0)}/{c.maxPoints}</strong></div>)}</div>
        <div className="int-wrap"><button className="int-secondary" disabled={busy} onClick={add}><Plus size={15}/> Add question</button><button className="int-secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button><button className="int-primary" disabled={busy||!draft.length||draft.some(q=>!q.question.trim())||!!allocation.error||(shared&&!allocation.valid)} onClick={()=>run(async()=>{await api.approveCandidateQuestions(interview.id,{questions:allocation.questions,...basis});await load();setDraft(null);return allocation.valid?"Questions approved and ready for assessment.":"Question set saved. Complete earlier rubric coverage before assessment.";})}>Approve & save questions</button></div>
      </>:interview.questions.length?<div className="int-section">{interview.questions.map((q,index)=><article className="int-question-read" key={q.questionId||index}><div className="int-between"><strong>{index+1}. {q.question}</strong>{q.maxPoints!=null&&interview.mapped_rubric_id===interview.interview_rubric_id&&<Badge>{q.maxPoints} marks</Badge>}</div><QuestionDetails question={{...q,relatedSkill:q.relatedSkill||skills.find(s=>s.id===q.criterionId)?.name,focus:q.focus||questionFocus(skills.find(s=>s.id===q.criterionId)),screeningMarks:q.screeningMarks??skills.find(s=>s.id===q.criterionId)?.awarded,screeningMaximum:q.screeningMaximum??skills.find(s=>s.id===q.criterionId)?.maxPoints}}/><p className="int-muted">Rubric: {criteria.find(c=>c.id===q.assessmentCriterionId&&interview.mapped_rubric_id===interview.interview_rubric_id)?.name||(shared?"Review and approve for the HR rubric":"Not mapped")}</p></article>)}</div>:<Empty text="No approved questions yet. Generate a question set or add your own."/>}
      {interview.questions_mapped&&!draft&&<button className="int-primary int-fit" onClick={()=>navigate("int-assessment")}>Open Assessment <ArrowRight size={16}/></button>}
    </div>
  </div>;
}
