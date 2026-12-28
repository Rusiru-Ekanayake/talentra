import React from "react";
import { screeningStage } from "./recruitmentMetrics.js";

const STAGES = [
  {label:"Applied",values:["applied"]},{label:"Screened",values:["screened"]},
  {label:"Shortlisted / Interview",values:["shortlisted","interview"]},
  {label:"Awaiting final decision",values:["decision_pending"]},
  {label:"Offer",values:["offer"]},{label:"Hired",values:["hired"]},{label:"Rejected",values:["rejected"]}
];
export default function PipelineTab({ applications = [], jobs = [], onMove, notice }) {
  return <section className="job-card" style={{ padding: 24 }}>
    <h2 className="job-title">Recruitment Pipeline</h2>
    {notice && <p role="status" className="step-desc">{notice}</p>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12 }}>
      {STAGES.map(stage => {
        const apps=applications.filter(a=>stage.values.includes(screeningStage(a)));
        return <section key={stage.label} style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: 12 }}>
          <h3>{stage.label} ({apps.length})</h3>
          {apps.map(a => <div key={a.id} style={{ borderTop: "1px solid #e2e8f0", padding: "12px 0" }}>
            <strong>{a.candidateCode}</strong>
            <p className="step-desc">{jobs.find(j=>j.id===a.jobId)?.title||a.jobId}</p>
            {(["applied","screened","shortlisted"].includes(a.status)||(a.status==="interview"&&!a.hasInterview))&&<button className="view-role-btn" onClick={()=>onMove(a.id,"interview")}>Shortlist for Interview</button>}
            {["applied","screened","shortlisted"].includes(a.status)&&<button className="view-role-btn" onClick={()=>onMove(a.id,"rejected")}>Reject</button>}
            {a.status==="rejected"&&!a.hasInterview&&<button className="view-role-btn" onClick={()=>onMove(a.id,"applied")}>Reopen</button>}
          </div>)}
        </section>
      })}
    </div>
  </section>;
}
