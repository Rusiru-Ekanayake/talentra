import React,{useState} from "react";
import {api} from "../services/api";
export default function TrackApplicationPage(){
  const [candidateCode,setCandidateCode]=useState("");
  const [trackingCode,setTrackingCode]=useState("");
  const [showCode,setShowCode]=useState(false);
  const [application,setApplication]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const field={width:"100%",padding:12,border:"1px solid #cbd5e1",borderRadius:8,marginTop:6};
  const statusLabels={applied:"Application received",screened:"Screening completed",shortlisted:"Shortlisted",interview:"Shortlisted for interview",decision_pending:"Awaiting final decision",offer:"Offer",hired:"Hired",rejected:"Not selected"};
  async function lookup(e){
    e.preventDefault();setBusy(true);setError("");setApplication(null);
    try{setApplication(await api.trackApplication(candidateCode.trim(),trackingCode.trim()))}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <section className="section-block"><div className="container" style={{maxWidth:760}}>
    <h1 className="section-title">Track your application</h1>
    <p className="step-desc">Use the Candidate ID and private tracking code from your application receipt. No account required.</p>
    <form className="job-card" style={{display:"grid",gap:14,padding:24,marginTop:16}} onSubmit={lookup}>
      <label>Candidate ID<input required maxLength={20} placeholder="CAND-2026-001" value={candidateCode} onChange={e=>{setCandidateCode(e.target.value);setApplication(null)}} style={field}/></label>
      <label>Private tracking code<input required maxLength={40} placeholder="7K2M-4X9P-W6RT" type={showCode?"text":"password"} autoCapitalize="characters" spellCheck={false} autoComplete="off" value={trackingCode} onChange={e=>{setTrackingCode(e.target.value);setApplication(null)}} style={field}/></label>
      <label style={{fontSize:13}}><input type="checkbox" checked={showCode} onChange={e=>setShowCode(e.target.checked)}/> Show tracking code</label>
      {error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
      <button type="submit" className="btn-red" disabled={busy}>{busy?"Checking...":"Check application status"}</button>
    </form>
    {application&&<article className="job-card" style={{padding:24,marginTop:16}}>
      <p style={{color:"#d90429",fontWeight:700}}>{application.candidateCode}</p>
      <h2 className="job-title">{application.jobTitle}</h2>
      <p className="step-desc">Applied: {new Date(application.appliedDate).toLocaleDateString()}</p>
      <div style={{padding:14,borderRadius:8,background:"#f1f5f9",margin:"12px 0"}}><strong>Current status: {statusLabels[application.status]||application.status}</strong></div>
      <h3>Recruitment updates</h3>
      {application.updates.length?application.updates.map((u,i)=><div key={i} style={{marginTop:10,padding:12,background:"#f8fafc",borderRadius:8}}>
        <small>{new Date(u.date).toLocaleString()}</small><p>{u.message}</p>
      </div>):<p>No updates yet.</p>}
    </article>}
  </div></section>;
}
