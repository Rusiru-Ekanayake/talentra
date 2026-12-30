import React,{useEffect,useRef,useState} from "react";
import { ArrowRight, CheckCircle2, ClipboardList, Save, Send, Sparkles, X } from "lucide-react";
import { api } from "../../services/api";
import { Badge, FeedbackRelevancePanel, Field, Overview, QuestionDetails, RubricOverview, SecurityNotice, SubmittedAssessment, SummaryView } from "./InterviewShared.jsx";
import { assessmentProgress,assessmentStatus,blankAssessment,completeAssessment,eligible,normalisedPayload,recommendationLabels,scoreText,sharedRubricLabel } from "./interviewData.js";

const feedbackFields={strengths:"Candidate strengths",improvements:"Areas for improvement",technical:"Technical observations",overall:"Overall interview feedback"};
export default function AssessmentPanel({interview,busy,run,load,navigate,mode="assessment"}){
  const saved=interview.assessment_draft;
  const [payload,setPayload]=useState(()=>saved?.current?structuredClone(saved.payload):blankAssessment(interview));
  const [generating,setGenerating]=useState(false);
  const [requestError,setRequestError]=useState(null);
  const [omitSummary,setOmitSummary]=useState(false);
  const [reviewReason,setReviewReason]=useState("");
  const [confirmation,setConfirmation]=useState(false);
  const [dialogError,setDialogError]=useState("");
  const modal=useRef(null);
  useEffect(()=>{if(confirmation&&modal.current&&!modal.current.open)modal.current.showModal();},[confirmation]);
  const progress=assessmentProgress(interview.questions,payload.questionRatings,interview.criteria);
  const normalized=normalisedPayload(payload);
  const changed=saved?.current&&JSON.stringify(normalized)!==JSON.stringify(normalisedPayload(saved.payload));
  const stale=!!saved?.ai_summary&&(!saved.current||saved.summaryOutdated||changed);
  const ready=eligible(interview)&&interview.questions_mapped;
  const complete=ready&&completeAssessment(interview,payload);
  const isReview=mode==="review";
  const relevance=saved?.current&&!changed?saved.feedback_relevance:null;
  const relevanceReady=!!relevance&&(!relevance.flags?.length||!!reviewReason.trim());
  const summaryError=requestError||(saved?.current&&!changed?saved.summary_error:null);
  const body=()=>({...normalized,rubricId:interview.interview_rubric_id,questionRevision:interview.question_revision,draftRevision:saved?.revision??0,omitSummary,...(relevance?.flags?.length&&reviewReason.trim()?{relevanceReview:{digest:relevance.digest,reason:reviewReason.trim()}}:{})});
  const changeQuestion=(questionId,patch)=>{setOmitSummary(false);setReviewReason("");setPayload(p=>({...p,questionRatings:p.questionRatings.map(q=>q.questionId===questionId?{...q,...patch}:q)}));};
  const changeCriterion=(criterionId,notes)=>{setOmitSummary(false);setReviewReason("");setPayload(p=>({...p,criterionObservations:p.criterionObservations.map(c=>c.criterionId===criterionId?{...c,notes}:c)}));};
  const changeFeedback=(key,value)=>{setOmitSummary(false);setReviewReason("");setPayload(p=>({...p,feedback:{...p.feedback,[key]:value}}));};
  const prerequisites=[
    {ok:eligible(interview)||!!interview.scorecard,label:interview.security_blocked?"Security flag must be cleared by HR":"Candidate eligible for interview",action:null},
    {ok:!!interview.questions_approved_at,label:"Candidate-specific questions approved",action:"int-questions"},
    {ok:!!interview.interview_rubric_id&&!!interview.criteria.length,label:interview.shared_rubric?"Assigned HR rubric available":"Assigned assessment rubric available",action:null},
    {ok:!!interview.questions_mapped,label:"Questions cover all rubric criteria",action:"int-questions"}
  ];
  return <div className="int-section">
    <Overview interview={interview}><div className="int-score"><small>Approved questions</small><strong>{interview.questions.length}</strong></div><div className="int-score"><small>{interview.shared_rubric?"HR rubric":"Interview rubric"}</small><strong>{sharedRubricLabel(interview)}</strong></div><Badge tone={interview.scorecard?"good":ready?"neutral":"warning"}>{assessmentStatus(interview)}</Badge></Overview>
    {!isReview&&<RubricOverview interview={interview}/>}
    {interview.scorecard?<SubmittedAssessment interview={interview} showBreakdown={!isReview} showFeedback={!isReview} showSummary={isReview}/>:<>
      <SecurityNotice interview={interview}/>
      {!ready?<div className="int-card int-section"><div className="int-card-heading"><div><h3>Assessment prerequisites</h3><p>Complete preparation before recording marks.</p></div><ClipboardList size={21}/></div>
        {prerequisites.map(({ok,label,action})=><div key={label} className="int-check"><CheckCircle2 size={19} color={ok?"#15803d":"#94a3b8"}/><span>{label}</span>{ok?<Badge tone="good">Complete</Badge>:action?<button className="int-secondary" onClick={()=>navigate(action)}>Open AI Questions <ArrowRight size={14}/></button>:<Badge tone="warning">Blocked</Badge>}</div>)}
      </div>:<>
        {saved&&!saved.current&&<div className="int-callout warning"><div><strong>Previous draft uses an older question pack or rubric</strong><p>It is retained until you save a new draft. Reassess using the current approved questions. The old marks cannot be carried over automatically.</p><details><summary>View previous draft notes</summary><p className="int-pre">{saved.payload?.feedback?.overall||"No overall feedback recorded."}</p>{saved.payload?.questionRatings?.map(q=><p key={q.questionId} className="int-pre">Question {q.questionId}: {q.points??"Unanswered"} — {q.notes}</p>)}</details></div></div>}
        <div className="int-assessment-summary int-card"><div><small>Interview total</small><strong>{progress.points}/{progress.max}</strong></div><div><small>Interview percentage</small><strong>{progress.max?Math.round(progress.points/progress.max*100):0}%</strong></div><div className="int-progress-block"><small>Assessment progress</small><strong>{progress.completed}/{progress.count} questions</strong><div className="int-progress-track"><div style={{width:`${progress.count?progress.completed/progress.count*100:0}%`}}/></div></div></div>
        {!isReview&&<div className="int-callout"><div><strong>{interview.shared_rubric?"Mark against the same HR-approved skills":"Earlier interview rubric retained"}</strong><p>Assess demonstrated ability independently from CV marks. Use the same standard across candidates: zero for no demonstrated knowledge, partial credit for incomplete answers, full marks for sound and complete application.</p></div></div>}
        {!isReview&&interview.criteria.map(c=>{const total=progress.totals.find(t=>t.id===c.id);return <section className="int-card int-section" key={c.id}>
          <div className="int-card-heading"><div><h3>{c.name}</h3><p>{c.description||"Assess the candidate against this shared criterion."}</p></div><Badge>{total.points}/{c.maxPoints} marks</Badge></div>
          {interview.questions.filter(q=>q.assessmentCriterionId===c.id).map((q,index)=>{const r=payload.questionRatings.find(r=>r.questionId===q.questionId);return <article key={q.questionId} className="int-question-editor">
            <div className="int-between"><strong>{index+1}. {q.question}</strong><Badge>{q.maxPoints} marks</Badge></div><QuestionDetails question={q}/>
            <div className="int-rating-row"><Field label={`Marks awarded (0–${q.maxPoints})`}><input type="number" min={0} max={q.maxPoints} step={1} value={r?.points??""} placeholder="Unanswered" disabled={busy} onChange={e=>changeQuestion(q.questionId,{points:e.target.value===""?null:Number(e.target.value)})}/></Field><Field label="Interviewer observation (required)"><textarea rows={3} disabled={busy} value={r?.notes||""} onChange={e=>changeQuestion(q.questionId,{notes:e.target.value})} placeholder="Record what the candidate demonstrated"/></Field></div>
          </article>})}
          <Field label="Criterion-level observations (optional)"><textarea rows={2} disabled={busy} value={payload.criterionObservations.find(r=>r.criterionId===c.id)?.notes||""} onChange={e=>changeCriterion(c.id,e.target.value)}/></Field>
        </section>})}
        {isReview&&!complete&&<div className="int-callout warning"><div><strong>Assessment incomplete</strong><p>Complete all marks, observations, overall feedback and recommendation in Assessment before generating a summary or submitting.</p></div><button className="int-secondary" onClick={()=>navigate("int-assessment")}>Open Assessment <ArrowRight size={14}/></button></div>}
        {!isReview&&<section className="int-card int-section"><div className="int-card-heading"><div><h3>Overall interview feedback</h3><p>Record your own findings and advisory recommendation. Only the Hiring Manager makes the final decision.</p></div></div>
          <div className="int-grid-2">{Object.entries(feedbackFields).map(([key,label])=><Field label={label+" (required)"} key={key}><textarea rows={4} value={payload.feedback[key]} disabled={busy} onChange={e=>changeFeedback(key,e.target.value)}/></Field>)}</div>
          <Field label="Interviewer recommendation"><select disabled={busy} value={payload.feedback.recommendation??""} onChange={e=>changeFeedback("recommendation",e.target.value||null)}><option value="">Select recommendation</option>{["yes","reservations","no"].map(k=><option key={k} value={k}>{recommendationLabels[k]}</option>)}</select></Field>
        </section>}
        {isReview&&<section className="int-card int-section"><div className="int-card-heading"><div><h3>AI summary and final review</h3><p>Review the summary before sending the completed assessment to the Hiring Manager.</p></div><button className="int-secondary" onClick={()=>navigate("int-assessment")}>View assessment <ArrowRight size={14}/></button></div><div className="int-between"><strong>Interviewer recommendation</strong><Badge>{recommendationLabels[payload.feedback.recommendation]||"Not recorded"}</Badge></div>
          <SummaryView summary={saved?.ai_summary} stale={stale} generating={generating} error={summaryError}/>
          <div className="int-wrap"><button className="int-secondary" disabled={busy||!complete} onClick={()=>run(async()=>{setGenerating(true);setRequestError(null);try{const result=await api.generateAssessmentSummary(interview.id,body());await load();return result.available?result.message:undefined;}catch(e){setRequestError("request_failed");throw e;}finally{setGenerating(false);}})}><Sparkles size={16}/>{generating?"Generating…":saved?.ai_summary?"Regenerate AI Summary":summaryError?"Retry AI Summary":"Generate AI Summary"}</button><span className="int-muted">Uses the completed recorded observations; saves assessment progress.</span></div>
          <FeedbackRelevancePanel result={relevance} reason={reviewReason} onReason={setReviewReason} busy={busy} onRevise={()=>navigate("int-assessment")} onMarkRelevant={(sourceId,reason)=>run(async()=>{const result=await api.markFeedbackRelevant(interview.id,{...body(),relevanceDismissal:{sourceId,digest:relevance.digest,reason}});await load();return result.message;})} onRefresh={()=>run(async()=>{await api.saveAssessmentDraft(interview.id,body());await load();return "Assessment saved and feedback relevance checked.";})}/>
        </section>}
        <div className="int-card int-actions"><div><strong>{saved?.current?(changed?"Unsaved changes":"Draft saved"):"Assessment not submitted"}</strong><p className="int-muted">{saved?.saved_at&&saved.current?`Last saved ${new Date(saved.saved_at).toLocaleString()}`:"Save progress at any time without advancing the candidate."}</p>{isReview&&!complete&&<p className="int-muted">Complete all question marks, observations and overall feedback to submit.</p>}{isReview&&complete&&!relevanceReady&&<p className="int-muted">Save the current assessment and review any flagged feedback before submitting.</p>}{!isReview&&!complete&&<p className="int-muted">Complete all marks, observations, feedback and recommendation before moving to Interview Review.</p>}</div><div className="int-wrap">{!isReview&&<button className="int-secondary" disabled={busy} onClick={()=>run(async()=>{await api.saveAssessmentDraft(interview.id,body());await load();return "Draft assessment saved.";})}><Save size={16}/> Save Draft</button>}{isReview?<button className="int-primary" disabled={busy||!complete||!relevanceReady} onClick={()=>{setDialogError("");setConfirmation(true);}}><Send size={16}/> Submit to Hiring Manager</button>:<button className="int-primary" disabled={busy||!complete} onClick={()=>run(async()=>{await api.saveAssessmentDraft(interview.id,body());await load();navigate("int-review");return "Assessment saved. Review the AI summary before submitting.";})}>Save & continue to Interview Review <ArrowRight size={16}/></button>}</div></div>
        {isReview&&confirmation&&<dialog ref={modal} className="int-dialog" onCancel={e=>{e.preventDefault();if(!busy)setConfirmation(false);}}><div className="int-card-heading"><h3>Submit interview assessment?</h3><button className="int-icon" aria-label="Close" disabled={busy} onClick={()=>setConfirmation(false)}><X size={20}/></button></div>
          <p>This completed assessment will be forwarded to the Hiring Manager. The candidate will move to Awaiting Final Decision and the assessment will become read-only.</p>
          <dl><dt>Candidate ID</dt><dd>{interview.candidate_code}</dd><dt>Vacancy</dt><dd>{interview.title}</dd><dt>CV screening</dt><dd>{scoreText(interview.cv_score,interview.cv_max)}</dd><dt>Interview score</dt><dd>{scoreText(progress.points,progress.max)}</dd><dt>Recommendation</dt><dd>{recommendationLabels[payload.feedback.recommendation]}</dd></dl>
          {stale&&<div className="int-callout warning"><div><strong>AI summary is outdated</strong><p>Return to Interview Review to regenerate it, or explicitly submit without the summary.</p><label className="int-checkbox"><input type="checkbox" checked={omitSummary} onChange={e=>setOmitSummary(e.target.checked)}/> Submit original scorecard without AI summary</label></div></div>}
          {!saved?.ai_summary&&<p className="int-muted">No AI summary is available; original observations will be submitted.</p>}
          {relevance?.flags?.length>0&&<div className="int-callout warning"><div><strong>Feedback relevance reviewed</strong><p>Flagged original observations and your rationale will be forwarded separately from the AI summary.</p></div></div>}
          {dialogError&&<p role="alert" className="int-error">{dialogError}</p>}
          <div className="int-wrap"><button className="int-secondary" disabled={busy} onClick={()=>setConfirmation(false)}>Cancel</button><button className="int-primary" disabled={busy||!relevanceReady||(stale&&!omitSummary)} onClick={()=>run(async()=>{try{await api.submitScorecard(interview.id,body());setConfirmation(false);await load();return "Interview assessment submitted. The candidate is awaiting the Hiring Manager's decision.";}catch(e){setDialogError(e.message);throw e;}})}>Confirm submission</button></div>
        </dialog>}
      </>}
    </>}
  </div>;
}
