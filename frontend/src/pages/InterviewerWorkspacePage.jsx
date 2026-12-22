import React,{useEffect,useState} from "react";
import {api} from "../services/api";

const input={display:"block",width:"100%",border:"1px solid #cbd5e1",borderRadius:8,padding:10,marginTop:4};
const names={gap:"Skill gap",claim:"Skill verification",experience:"Experience verification"};

export default function InterviewerWorkspacePage({currentUser,activeTab}) {
  const [interviews,setInterviews]=useState([]);
  const [selectedId,setSelectedId]=useState("");
  const [roleId,setRoleId]=useState("");
  const [rubricDraft,setRubricDraft]=useState([]);
  const [scores,setScores]=useState({});
  const [draft,setDraft]=useState([]);
  const [engine,setEngine]=useState("");
  const [comments,setComments]=useState("");
  const [recommendation,setRecommendation]=useState("yes");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const load=()=>api.listInterviews().then(setInterviews);
  useEffect(()=>{load().catch(e=>setNotice(e.message));},[]);
  const ordered=[...interviews.filter(i=>i.status==="scheduled"),...interviews.filter(i=>i.status!=="scheduled")];
  const selected=ordered.find(i=>String(i.id)===selectedId)||ordered[0];
  const roles=[...new Map(ordered.map(i=>[i.job_id,i])).values()];
  const role=roles.find(i=>i.job_id===roleId)||roles[0];
  useEffect(()=>{setScores({});setComments("");setRecommendation("yes");setDraft([]);setEngine("");},[selected?.id,selected?.interview_rubric_id]);
  useEffect(()=>{setRubricDraft(role?.active_criteria?.map(c=>({...c}))||[]);},[role?.job_id,role?.active_rubric_version]);
  async function run(work){setBusy(true);setNotice("");try{await work()}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  const updateCriterion=(i,patch)=>setRubricDraft(old=>old.map((c,j)=>i===j?{...c,...patch}:c));
  const hasPendingRole=role&&interviews.some(i=>i.job_id===role.job_id&&i.status==="scheduled");
  const total=selected?.criteria.reduce((n,c)=>n+Number(scores[c.id]||0),0)||0;
  const maximum=selected?.criteria.reduce((n,c)=>n+c.maxPoints,0)||0;

  return <section className="section-block"><div className="container" style={{maxWidth:1000}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
      <div><h1 className="section-title">{activeTab==="int-rubrics"?"Interview Rubrics":activeTab==="int-scorecards"?"Interview Scorecards":"Interviews"}</h1><p className="step-desc">{currentUser.fullName}</p></div>
      <button className="view-role-btn" disabled={busy} onClick={()=>run(load)}>Refresh</button>
    </div>
    {notice&&<p role="status" style={{margin:"12px 0"}}>{notice}</p>}
    {!interviews.length?<div className="job-card" style={{padding:20,marginTop:16}}>No candidates have been sent to you yet.</div>:activeTab==="int-rubrics"?(
      <div className="job-card" style={{padding:20,display:"grid",gap:14,marginTop:16}}>
        <label>Job role<select style={input} value={role.job_id} disabled={busy} onChange={e=>setRoleId(e.target.value)}>{roles.map(r=><option key={r.job_id} value={r.job_id}>{r.title}</option>)}</select></label>
        <div><h2 className="job-title">Interview marking criteria</h2><p className="step-desc">{role.active_rubric_version?"Published version "+role.active_rubric_version:"Not published yet. Edit the starter criteria or create your own."} · Internal interviewer rubric, separate from CV screening.</p></div>
        {rubricDraft.map((c,i)=><div key={i} style={{border:"1px solid #e2e8f0",borderRadius:8,padding:12,display:"grid",gap:8}}>
          <label>Criterion<input style={input} value={c.name} maxLength={160} disabled={busy||!hasPendingRole} onChange={e=>updateCriterion(i,{name:e.target.value})}/></label>
          <label>What to assess<textarea style={input} rows={2} maxLength={1000} value={c.description||""} disabled={busy||!hasPendingRole} onChange={e=>updateCriterion(i,{description:e.target.value})}/></label>
          <div style={{display:"flex",alignItems:"end",gap:10}}><label>Maximum marks<input type="number" style={input} min={1} max={100} disabled={busy||!hasPendingRole} value={c.maxPoints} onChange={e=>updateCriterion(i,{maxPoints:e.target.value})}/></label>
          <button className="view-role-btn" disabled={busy||!hasPendingRole} onClick={()=>setRubricDraft(old=>old.filter((_,j)=>j!==i))}>Remove</button></div>
        </div>)}
        <strong>Total marks: {rubricDraft.reduce((n,c)=>n+Number(c.maxPoints||0),0)}</strong>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <button className="view-role-btn" disabled={busy||!hasPendingRole||rubricDraft.length>=15} onClick={()=>setRubricDraft(old=>[...old,{name:"",description:"",maxPoints:10}])}>Add criterion</button>
          <button className="btn-red" disabled={busy||!hasPendingRole||!rubricDraft.length||rubricDraft.some(c=>c.name.trim().length<2||!Number.isInteger(Number(c.maxPoints))||Number(c.maxPoints)<1||Number(c.maxPoints)>100)} onClick={()=>run(async()=>{
            await api.publishInterviewRubric(role.job_id,rubricDraft.map(c=>({name:c.name,description:c.description||"",maxPoints:Number(c.maxPoints)})));
            await load();setNotice("Interview rubric published for this job role.");
          })}>Publish interview rubric</button>
        </div>
        <p className="step-desc">Publishing applies the new version to pending interviews for this role. Submitted scorecards retain their previous version.</p>
      </div>
    ):<>
      <div className="job-card" style={{padding:20,marginTop:16,display:"grid",gap:12}}>
        <label>Candidate<select style={input} disabled={busy} value={String(selected.id)} onChange={e=>setSelectedId(e.target.value)}>{ordered.map(i=><option key={i.id} value={String(i.id)}>{i.candidate_code} — {i.title} ({i.status==="completed"?"submitted":"pending"})</option>)}</select></label>
        <p className="step-desc">Received: {new Date(selected.created_at||selected.scheduled_at).toLocaleString()} · {selected.cv_score==null?"CV score unavailable":`CV screening score: ${selected.cv_score}/${selected.cv_max}`}</p>
        {activeTab==="int-interviews"&&<>
          <h2 className="job-title">Interview questions</h2>
          <p className="step-desc">Use the CV screening evidence and missing skills to prepare questions. Review and edit before approval.</p>
          {selected.status==="scheduled"&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <button className="btn-red" disabled={busy} onClick={()=>run(async()=>{const result=await api.generateCandidateQuestions(selected.id);setDraft(result.questions);setEngine(result.engine)})}>Generate questions</button>
            {selected.questions.length>0&&<button className="view-role-btn" disabled={busy} onClick={()=>{setDraft(selected.questions.map(q=>({...q})));setEngine("Saved question pack")}}>Edit approved questions</button>}
          </div>}
          {draft.length>0&&<div style={{display:"grid",gap:10}}>
            <small>{engine} — review before approval</small>
            {draft.map((q,i)=><label key={i}>{names[q.kind]} · {selected.question_criteria.find(c=>c.id===q.criterionId)?.name}
              <textarea rows={2} maxLength={500} style={input} value={q.question} onChange={e=>setDraft(items=>items.map((item,j)=>i===j?{...item,question:e.target.value}:item))}/>
            </label>)}
            <button className="btn-red" disabled={busy||draft.some(q=>q.question.trim().length<5)} onClick={()=>run(async()=>{await api.approveCandidateQuestions(selected.id,draft);await load();setDraft([]);setNotice("Interview questions approved.")})}>Approve questions</button>
          </div>}
          <h3>Approved questions</h3>
          {selected.questions.length?<ol style={{paddingLeft:22}}>{selected.questions.map((q,i)=><li key={i}><strong>{names[q.kind]}: </strong>{q.question}</li>)}</ol>:<p>No approved questions yet.</p>}
          <p className="step-desc">Use Interview Rubrics to set the marking criteria. Use Scorecards during the interview to record marks and final remarks.</p>
        </>}
        {activeTab==="int-scorecards"&&<>
          <h2 className="job-title">Interview scorecard</h2>
          {selected.questions.length>0&&<details><summary>Approved interview questions</summary><ol style={{paddingLeft:22}}>{selected.questions.map((q,i)=><li key={i}>{q.question}</li>)}</ol></details>}
          {selected.scorecard?<div><strong>Submitted to hiring manager</strong><p>Interview score: {selected.scorecard.ratings.reduce((n,r)=>n+r.points,0)}/{maximum}</p><ul>{selected.criteria.map(c=><li key={c.id}>{c.name}: {selected.scorecard.ratings.find(r=>r.criterionId===c.id)?.points??"—"}/{c.maxPoints}</li>)}</ul><p>{selected.scorecard.comments}</p><p>Recommendation: {selected.scorecard.recommendation.replaceAll("_"," ")}</p></div>
          :!selected.criteria.length?<p>Create and publish an interview rubric for this job in the Interview Rubrics tab first.</p>:<form style={{display:"grid",gap:12}} onSubmit={e=>{e.preventDefault();run(async()=>{
            await api.submitScorecard(selected.id,{ratings:selected.criteria.map(c=>({criterionId:c.id,points:Number(scores[c.id])})),recommendation,comments});
            await load();setNotice("Scorecard and final remarks sent to the hiring manager.");
          })}}>
            <strong>Interview rubric v{selected.rubric_version} · {total}/{maximum} marks</strong>
            {selected.criteria.map(c=><label key={c.id}>{c.name} (max {c.maxPoints})
              <small style={{display:"block"}}>{c.description}</small>
              <input required style={input} type="number" min={0} max={c.maxPoints} value={scores[c.id]??""} onChange={e=>setScores(old=>({...old,[c.id]:e.target.value}))}/>
            </label>)}
            <label>Recommendation<select style={input} value={recommendation} onChange={e=>setRecommendation(e.target.value)}>{["strong_yes","yes","no","strong_no"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
            <label>Final remarks<textarea required rows={4} style={input} value={comments} maxLength={3000} onChange={e=>setComments(e.target.value)}/></label>
            {!selected.questions_approved_at&&<p>Approve the interview questions first.</p>}
            <button className="btn-red" type="submit" disabled={busy||selected.status!=="scheduled"||!selected.questions_approved_at||!comments.trim()}>Submit to Hiring Manager</button>
          </form>}
        </>}
      </div>
    </>}
  </div></section>;
}
