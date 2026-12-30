import React,{useState} from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileText, ShieldAlert } from "lucide-react";
import { kindLabel, recommendationLabels, scoreText, maximum, sharedRubricLabel, summaryErrorMessage } from "./interviewData.js";

export const Badge=({children,tone="neutral"})=><span className={`int-badge int-badge-${tone}`}>{children}</span>;
export function Empty({text}){return <div className="int-empty"><ClipboardCheck size={25}/><p>{text}</p></div>}
export function Field({label,children}){return <label className="int-field"><span>{label}</span>{children}</label>}
export function Score({score,max,label="CV screening"}){return <div className="int-score"><small>{label}</small><strong>{scoreText(score,max)}</strong></div>}
export function Overview({interview,children}){
  return <div className="int-card int-overview"><div><span className="int-eyebrow">Anonymous candidate</span><h2>{interview.candidate_code}</h2><p>{interview.title}{interview.department?" · "+interview.department:""}</p></div><Score score={interview.cv_score} max={interview.cv_max}/>{children}</div>;
}
export function SecurityNotice({interview}){
  return interview.security_blocked?<div className="int-callout warning"><ShieldAlert size={19}/><div><strong>Security review required</strong><p>HR must clear the flag under Pipeline → Security Review before interview preparation or assessment can continue.</p></div></div>:null;
}
export function CvEvidence({interview,compact=false}){
  const skills=interview.cv_context?.skills||[];
  return <div className="int-card int-section">
    <div className="int-card-heading"><div><h3>CV screening evidence</h3><p>Approved vacancy skills and supporting evidence from the screened CV.</p></div><FileText size={20}/></div>
    {interview.cv_context?.summary&&<div className="int-soft"><strong>Anonymised candidate summary</strong><p className="int-pre">{interview.cv_context.summary}</p></div>}
    {!skills.length?<Empty text="No screening evidence available for this interview."/>: <div className={compact?"int-skill-list":"int-skill-grid"}>
    {["Must-have","Nice-to-have"].map(category=><section key={category}><h4>{category} skills</h4>
      {skills.filter(s=>s.category===category).length===0?<p className="int-muted">No skills in this category.</p>:skills.filter(s=>s.category===category).map(s=><article className="int-skill" key={s.id}>
      <div className="int-between"><strong>{s.name}</strong><Badge tone={s.insufficient?"warning":"good"}>{s.insufficient?"Skill gap / limited evidence":"Verified evidence"}</Badge></div>
      {s.awarded!=null&&<small>{s.awarded}/{s.maxPoints} screening marks</small>}
      <p className="int-pre">{s.evidence||"No verified supporting CV evidence."}</p>
      </article>)}</section>)}
    </div>}
  </div>;
}
export function QuestionDetails({question}){
  return <div className="int-question-meta"><div className="int-wrap"><Badge tone={question.kind==="gap"?"warning":"neutral"}>{question.focus||kindLabel(question.kind)}</Badge>{question.screeningMarks!=null&&<span>CV: {question.screeningMarks}/{question.screeningMaximum} marks</span>}{question.relatedSkill&&<span>{question.relatedSkill}</span>}{question.skillCategory&&<span>{question.skillCategory}</span>}</div>
    {question.reason&&<p><strong>Reason:</strong> {question.reason}</p>}
    {question.evidence&&<p className="int-pre"><strong>CV evidence:</strong> {question.evidence}</p>}
    {question.contextQuote&&<p className="int-pre"><strong>Related CV context (not proof of this skill):</strong> {question.contextQuote}</p>}
    {question.gap&&<p><strong>Skill gap:</strong> {question.gap}</p>}
  </div>;
}
export function RubricOverview({interview}){
  if(!interview.criteria?.length)return null;
  const shared=interview.shared_rubric;
  return <section className="int-card int-section">
    <div className="int-card-heading"><div><h3>Interview assessment rubric</h3><p>{shared?"Uses the same HR-approved vacancy criteria. Interview marks are awarded independently of the CV screening marks.":"This assessment retains its original rubric version so earlier marks remain valid."}</p></div><Badge tone={shared?"good":"neutral"}>{shared?"HR Approved":"Earlier rubric"}</Badge></div>
    <div className="int-rubric-meta">
      <div className="int-score"><small>Rubric source</small><strong>{shared?"HR CV Screening Rubric":"Original interview rubric"}</strong></div>
      <div className="int-score"><small>Version</small><strong>{sharedRubricLabel(interview)}</strong></div>
      <div className="int-score"><small>Maximum marks</small><strong>{maximum(interview.criteria)}</strong></div>
      <div className="int-score"><small>Access</small><strong>Read-only</strong></div>
    </div>
    <details className="int-disclosure"><summary>View rubric criteria ({interview.criteria.length})</summary><div className="int-table-scroll"><table className="int-table"><thead><tr><th>Criterion</th><th>Maximum marks</th></tr></thead><tbody>{interview.criteria.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.maxPoints}</td></tr>)}</tbody></table></div></details>
  </section>;
}
export function FeedbackRelevancePanel({result,reason="",onReason,onRevise,onRefresh,onMarkRelevant,busy=false,readOnly=false}){
  const [correction,setCorrection]=useState(null);
  const [correctionReason,setCorrectionReason]=useState("");
  if(!result)return <div className="int-soft int-section"><div className="int-between"><strong>Feedback relevance check</strong><Badge>{readOnly?"Not recorded":"Not checked"}</Badge></div><p className="int-muted">{readOnly?"This earlier assessment predates the relevance check.":"Save the current observations to refresh the check before submission."}</p>{onRefresh&&<button className="int-secondary int-fit" disabled={busy} onClick={onRefresh}>Save and check feedback</button>}</div>;
  const flags=result.flags||[];
  const dismissals=result.dismissals||[];
  const hasFlags=flags.length>0;
  const checkStatus=result.contextualStatus||(readOnly?"legacy":"not_run");
  const aiStatus={
    checked:["AI context checked","good"],
    partial:["AI context partially checked","warning"],
    unavailable:["AI context unavailable","warning"],
    no_sources:["No remaining notes to check","neutral"],
    not_run:["AI context not checked","neutral"],
    legacy:["AI context not recorded","neutral"]
  }[checkStatus]||["AI context not recorded","neutral"];
  const ruleStatus=hasFlags?`${flags.length} flagged observation${flags.length===1?"":"s"}`:checkStatus==="checked"?"No potential concerns detected":"No rule matches";
  return <section className="int-soft int-section int-relevance" aria-label="Feedback relevance check">
    <div className="int-between"><strong>Feedback relevance check</strong><Badge tone={hasFlags?"warning":checkStatus==="checked"?"good":"neutral"}>{ruleStatus}</Badge></div>
    <div className="int-wrap"><Badge tone="neutral">Rule-based check</Badge><Badge tone={aiStatus[1]}>{aiStatus[0]}</Badge></div>
    <p className="int-muted">Active flags are excluded from the AI summary. Interview marks remain unchanged.</p>
    {!readOnly&&checkStatus==="not_run"&&<p className="int-muted">Generate the AI summary to check the context of your notes.</p>}
    {["partial","unavailable"].includes(checkStatus)&&<p className="int-muted">AI check incomplete. Review the original notes manually; existing flags still apply.</p>}
    {hasFlags&&<>
      {flags.map(f=>{
        const ai=f.matches.filter(m=>m.method==="ai");
        const rule=f.matches.filter(m=>m.method!=="ai");
        const hasAppearance=ai.some(m=>m.category==="appearance");
        const reasons=ai.filter(m=>!hasAppearance||m.category!=="personal_characteristic").map(m=>m.reason);
        return <article className="int-relevance-flag" key={f.sourceId}>
          <strong>{f.label}</strong>
          <p className="int-pre">{f.originalNote}</p>
          <div className="int-wrap">{ai.length>0&&<Badge tone="warning">AI contextual flag</Badge>}{rule.length>0&&<Badge tone="warning">Rule match</Badge>}</div>
          {f.pendingSplit?<p className="int-muted">Earlier concern covers this whole field. Regenerate the summary or revise the notes to isolate it.</p>:<>
            {ai.length>0&&<p className="int-muted">{[...new Set(reasons)].join(" ")}</p>}
            {rule.length>0&&<p className="int-muted">{[...new Set(rule.map(m=>m.reason))].join(" ")}</p>}
          </>}
          {!readOnly&&onMarkRelevant&&ai.length>0&&!rule.length&&!f.pendingSplit&&
            (correction===f.sourceId?<div className="int-section">
              <Field label="Why is this feedback job-relevant?"><textarea rows={2} disabled={busy} value={correctionReason} onChange={e=>setCorrectionReason(e.target.value)} placeholder="Explain how this relates to the vacancy."/></Field>
              <div className="int-wrap"><button className="int-secondary" disabled={busy} onClick={()=>{setCorrection(null);setCorrectionReason("");}}>Cancel</button><button className="int-secondary" disabled={busy||!correctionReason.trim()} onClick={()=>onMarkRelevant(f.sourceId,correctionReason.trim())}>Confirm relevance</button></div>
            </div>:<button className="int-secondary int-fit" disabled={busy} onClick={()=>{setCorrection(f.sourceId);setCorrectionReason("");}}>Mark as relevant</button>)}
        </article>;
      })}
      {readOnly?<div><strong>Recorded human review</strong><p className="int-pre">{result.review?.reason||"Review rationale not recorded."}</p>{result.review?.reviewedAt&&<p className="int-muted">Reviewed {new Date(result.review.reviewedAt).toLocaleString()}</p>}</div>:<>
        <button className="int-secondary int-fit" disabled={busy} onClick={onRevise}>Revise observations <span aria-hidden="true">→</span></button>
        <Field label="Review rationale (required if retaining flags)"><textarea rows={3} disabled={busy} value={reason} onChange={e=>onReason(e.target.value)} placeholder="Explain why you are retaining the flagged feedback."/></Field>
        <p className="int-muted">Original notes and review rationale are retained for accountability.</p>
      </>}
    </>}
    {dismissals.length>0&&<details className="int-disclosure"><summary>Marked relevant by interviewer ({dismissals.length})</summary>{dismissals.map(f=><div className="int-soft int-section" key={f.sourceId}><strong>{f.label}</strong><p className="int-pre">{f.originalNote}</p><Badge tone="good">Human reviewed</Badge><p className="int-pre">{f.reason}</p>{f.reviewedAt&&<p className="int-muted">Reviewed {new Date(f.reviewedAt).toLocaleString()}</p>}</div>)}</details>}
  </section>;
}
export function SummaryView({summary,unavailable=false,stale=false,generating=false,error=null}){
  const visibleSummary=summary&&!stale;
  return <div className="int-soft int-summary" aria-busy={generating}>
    <div className="int-between"><strong>AI feedback summary</strong>{generating?<Badge tone="info">Generating</Badge>:error?<Badge tone="error">Generation Failed</Badge>:stale?<Badge tone="warning">Outdated</Badge>:summary?<Badge tone="good">Generated · {summary.engine}</Badge>:unavailable?<Badge>Not Included</Badge>:<Badge>Not Generated</Badge>}</div>
    {generating?<p role="status">Qwen is reviewing the recorded interview observations. This may take a few minutes.</p>:<>
      {error&&<div role="alert" className="int-callout warning"><div><strong>{summaryErrorMessage(error)}</strong><p>{visibleSummary?"Your previous valid summary is retained.":error==="request_failed"?"Return to Assessment to save your changes if needed.":"Your original assessment is saved and can still be submitted."}</p></div></div>}
      {stale?<p>This summary reflects earlier observations, marks or relevance checks. Regenerate it before including it with the scorecard.</p>:visibleSummary?<>{summary.sections?.length?summary.sections.map(s=><div key={s.heading}><h4>{s.heading}</h4>{s.items?.length?<ul>{s.items.map((item,n)=><li key={n} className="int-pre">{item.quote}</li>)}</ul>:<p className="int-muted">No supporting observation recorded.</p>}</div>):<p className="int-pre">{summary.summary}</p>}<p className="int-muted">Review against the original recorded observations. AI does not assign marks or decide hiring outcomes.</p></>:!error&&<p>{unavailable?"No AI summary was included at submission. Review the original interviewer observations.":"No AI summary has been generated."}</p>}
    </>}
  </div>;
}
export function SubmittedAssessment({interview,showEvidence=false,showBreakdown=true,showFeedback=true,showSummary=true}){
  const s=interview.scorecard;
  if(!s)return null;
  const questions=s.question_snapshot||interview.questions||[];
  const total=(s.ratings||[]).reduce((n,r)=>n+r.points,0);
  const max=maximum(interview.criteria);
  return <div className="int-section int-review">
    <div className="int-callout good"><CheckCircle2 size={20}/><div><strong>Submitted to Hiring Manager</strong><p>{s.submitted_at?new Date(s.submitted_at).toLocaleString():"Submission date not recorded"} · {interview.interviewer_name||"Assigned interviewer"}</p></div></div>
    <div className="int-review-metrics"><Score score={interview.cv_score} max={interview.cv_max}/><Score label="Interview score" score={total} max={max}/><div className="int-score"><small>{interview.shared_rubric?"HR rubric":"Interview rubric"}</small><strong>{sharedRubricLabel(interview)}</strong></div></div>
    {showEvidence&&<details className="int-disclosure"><summary>Supporting CV evidence</summary><CvEvidence interview={interview} compact/></details>}
    {showBreakdown&&<div className="int-card int-section"><h3>Assessment breakdown</h3>
      {interview.criteria.map(c=><div className="int-criterion" key={c.id}><div className="int-between"><strong>{c.name}</strong><Badge>{s.ratings?.find(r=>r.criterionId===c.id)?.points??"—"}/{c.maxPoints}</Badge></div><p className="int-muted">{c.description}</p>
        {questions.filter(q=>q.assessmentCriterionId===c.id).map(q=>{const r=s.question_ratings?.find(r=>r.questionId===q.questionId);return <div className="int-question-read" key={q.questionId}><div className="int-between"><strong>{q.question}</strong><Badge>{r?.points??"—"}/{q.maxPoints}</Badge></div><QuestionDetails question={q}/><p className="int-pre"><strong>Interviewer observation:</strong> {r?.notes||"Not recorded"}</p></div>;})}
        {s.criterion_observations?.find(r=>r.criterionId===c.id)?.notes&&<p className="int-pre"><strong>Criterion observations:</strong> {s.criterion_observations.find(r=>r.criterionId===c.id).notes}</p>}
      </div>)}
      {!s.question_ratings&&questions.length>0&&<details className="int-disclosure"><summary>Previously approved interview questions</summary>{questions.map((q,n)=><p key={n}>{q.question}</p>)}</details>}
    </div>}
    {showFeedback&&<div className="int-card int-section"><h3>Original interviewer feedback</h3><Badge>{recommendationLabels[s.recommendation]||s.recommendation}</Badge>
      {s.structured_feedback?Object.entries({strengths:"Strengths",improvements:"Areas for improvement",technical:"Technical observations",overall:"Overall feedback"}).map(([k,label])=><div key={k}><h4>{label}</h4><p className="int-pre">{s.structured_feedback[k]}</p></div>):<p className="int-pre">{s.comments}</p>}
    </div>}
    {showSummary&&<div className="int-card int-section"><h3>Interview review</h3><Badge>{recommendationLabels[s.recommendation]||s.recommendation}</Badge><SummaryView summary={s.ai_summary} unavailable={!s.ai_summary}/><FeedbackRelevancePanel result={s.feedback_relevance} readOnly/></div>}
  </div>;
}
