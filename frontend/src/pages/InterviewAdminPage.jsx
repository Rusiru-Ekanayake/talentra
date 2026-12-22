import React,{useEffect,useState} from "react";
import {api} from "../services/api";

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
      const total=i.scorecard.ratings.reduce((n,r)=>n+r.points,0);
      const maximum=i.criteria.reduce((n,c)=>n+c.maxPoints,0);
      const canDecide=pending.includes(i);
      return <article key={i.id} className="job-card" style={{padding:20,marginTop:12,display:"grid",gap:12}}>
        <div><strong>{i.candidate_code} — {i.title}</strong>
          <p className="step-desc">Interviewer: {i.interviewer_name} · {i.application_status==="decision_pending"?"Awaiting final decision":i.application_status}</p></div>
        <div style={{display:"flex",gap:24,flexWrap:"wrap"}}>
          <div><small>CV screening</small><h2>{i.cv_score==null?"—":i.cv_score+"/"+i.cv_max}</h2></div>
          <div><small>Interview score</small><h2>{total}/{maximum}</h2></div>
        </div>
        <div><strong>Interview rubric {i.rubric_version?"v"+i.rubric_version:"(previous scoring format)"}</strong><ul>{i.criteria.map(c=><li key={c.id}>{c.name}: {i.scorecard.ratings.find(r=>r.criterionId===c.id)?.points??"—"}/{c.maxPoints}</li>)}</ul></div>
        <div><strong>Interviewer recommendation: </strong>{i.scorecard.recommendation.replaceAll("_"," ")}<p style={{whiteSpace:"pre-wrap"}}>{i.scorecard.comments}</p></div>
        <button className="view-role-btn" disabled={busy} onClick={()=>run(async()=>{const result=await api.feedbackSummary(i.id);setSummary(prev=>({...prev,[i.id]:result}))})}>Summarise feedback</button>
        {summary[i.id]&&<div><small>{summary[i.id].engine} — review against the scorecard</small><p>{summary[i.id].summary}</p></div>}
        {canDecide&&<div style={{display:"grid",gap:8}}>
          <label>Decision reason<textarea style={{display:"block",width:"100%",padding:10,border:"1px solid #cbd5e1",borderRadius:8}} value={reasons[i.id]||""} rows={2} maxLength={1000} onChange={e=>setReasons(prev=>({...prev,[i.id]:e.target.value}))}/></label>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {(i.application_status==="offer"?["hired","rejected"]:["offer","rejected"]).map(status=><button key={status} className={status==="rejected"?"btn-outline-red":"btn-red"} disabled={busy||!(reasons[i.id]||"").trim()} onClick={()=>run(async()=>{await api.updateStatus(i.app_code,status,reasons[i.id]);await refresh();setNotice("Decision saved and candidate status updated.")})}>{status==="offer"?"Approve offer":status==="hired"?"Confirm hire":"Reject"}</button>)}
          </div>
        </div>}
      </article>
    })}
  </div></section>;
}
