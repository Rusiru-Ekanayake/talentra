import React,{useEffect,useState} from "react";
import {api} from "../services/api";
import { SubmittedAssessment } from "./interviewer/InterviewShared.jsx";
import "../styles/interviewer.css";

export default function InterviewAdminPage() {
  const [interviews,setInterviews]=useState([]);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [summary,setSummary]=useState({});
  const [reasons,setReasons]=useState({});
  const refresh=()=>api.listInterviews().then(setInterviews);
  useEffect(()=>{refresh().catch(e=>setNotice(e.message));},[]);
  async function run(work){setBusy(true);setNotice("");try{await work()}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  const pending=interviews.filter(i=>["decision_pending","interview","offer"].includes(i.application_status));
  const decided=interviews.filter(i=>!pending.includes(i));
  return <section className="section-block"><div className="container" style={{maxWidth:1000}}>
    <h1 className="section-title">Final Decisions</h1>
    <p className="step-desc">Review completed interviews and make the final hiring decision.</p>
    {notice&&<p role="status" style={{margin:"12px 0"}}>{notice}</p>}
    <h2 className="job-title" style={{margin:"16px 0 10px"}}>Awaiting decision ({pending.length})</h2>
    {!pending.length&&<p>No completed interviews awaiting a decision.</p>}
    {[...pending,...decided].map(i=>{
      const canDecide=pending.includes(i);
      return <article key={i.id} className="job-card" style={{padding:20,marginTop:12,display:"grid",gap:12}}>
        <div><strong>{i.candidate_code} — {i.title}</strong>
          <p className="step-desc">Interviewer: {i.interviewer_name} · {i.application_status==="decision_pending"?"Awaiting final decision":i.application_status}</p></div>
        <SubmittedAssessment interview={i} showEvidence/>
        {!i.scorecard.structured_feedback&&<><button className="view-role-btn" disabled={busy} onClick={()=>run(async()=>{const result=await api.feedbackSummary(i.id);setSummary(prev=>({...prev,[i.id]:result}))})}>Summarise legacy feedback</button>
        {summary[i.id]&&<div><small>{summary[i.id].engine} — review against the scorecard</small><p>{summary[i.id].summary}</p></div>}</>}
        {i.security_blocked&&<p role="status" style={{color:"#92400e"}}>Review the security flag with HR before progressing this candidate.</p>}
        {canDecide&&<div style={{display:"grid",gap:8}}>
          <label>Decision reason<textarea style={{display:"block",width:"100%",padding:10,border:"1px solid #cbd5e1",borderRadius:8}} value={reasons[i.id]||""} rows={2} maxLength={1000} onChange={e=>setReasons(prev=>({...prev,[i.id]:e.target.value}))}/></label>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {(i.application_status==="offer"?["hired","rejected"]:["offer","rejected"]).map(status=><button key={status} className={status==="rejected"?"btn-outline-red":"btn-red"} disabled={busy||!(reasons[i.id]||"").trim()||(i.security_blocked&&status!=="rejected")} onClick={()=>run(async()=>{await api.updateStatus(i.app_code,status,reasons[i.id]);await refresh();setNotice("Decision saved and candidate status updated.")})}>{status==="offer"?"Approve offer":status==="hired"?"Confirm hire":"Reject"}</button>)}
          </div>
        </div>}
      </article>
    })}
  </div></section>;
}
