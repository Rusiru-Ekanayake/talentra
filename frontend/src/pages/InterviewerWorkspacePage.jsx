import React,{useEffect,useState} from "react";
import { Users, FileText, CalendarCheck, ClipboardCheck, Search, RefreshCw, ArrowRight } from "lucide-react";
import { api } from "../services/api";
import InterviewPreparation from "./interviewer/InterviewPreparation.jsx";
import AssessmentPanel from "./interviewer/AssessmentPanel.jsx";
import { Badge, CvEvidence, Empty, Field, Overview, SecurityNotice } from "./interviewer/InterviewShared.jsx";
import { assessmentStatus, filterInterviews, readiness, scoreText } from "./interviewer/interviewData.js";
import "../styles/interviewer.css";

const titles={
  "int-interviews":["Interviews","Prepare and manage interviews for your assigned candidates."],
  "int-questions":["AI Interview Questions","Generate and approve personalised questions based on each candidate’s CV."],
  "int-assessment":["Interview Assessment","Record interview marks and observations against the assigned rubric."],
  "int-review":["Interview Review","Review the AI summary and submit the completed assessment to the Hiring Manager."],
};
export default function InterviewerWorkspacePage({activeTab,setActiveTab}){
  const [interviews,setInterviews]=useState([]);
  const [selectedId,setSelectedId]=useState("");
  const [filters,setFilters]=useState({search:"",job:"",status:""});
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const load=async()=>{const data=await api.listInterviews();setInterviews(data);return data;};
  useEffect(()=>{load().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
  async function run(work){setBusy(true);setNotice("");setError("");try{const message=await work();if(typeof message==="string")setNotice(message);return true;}catch(e){setError(e.message);return false;}finally{setBusy(false);}}
  const ordered=[...interviews].sort((a,b)=>(a.status==="completed")-(b.status==="completed")||new Date(b.created_at)-new Date(a.created_at));
  const visible=filterInterviews(ordered,filters);
  const selected=ordered.find(i=>String(i.id)===selectedId)||ordered[0];
  useEffect(()=>{if(selected&&String(selected.id)!==selectedId)setSelectedId(String(selected.id));},[selected?.id,selectedId]);
  const visibleSelected=visible.some(i=>i.id===selected?.id)?selected:null;
  const chooseCandidate=i=>{if(i.id!==selected?.id){setNotice("");setError("");}setSelectedId(String(i.id));};
  const questionsTab=activeTab==="int-questions";
  const assessmentTab=activeTab==="int-assessment";
  const reviewTab=activeTab==="int-review";
  const roles=[...new Map(ordered.map(i=>[i.job_id,i])).values()];
  const navigate=tab=>{if(tab==="int-interviews")setFilters({search:"",job:"",status:""});if(selected)setSelectedId(String(selected.id));setActiveTab(tab);};
  const [title,subtitle]=titles[activeTab]||titles["int-interviews"];
  const metrics=[
    [Users,"Assigned Candidates",interviews.length],
    [FileText,"Pending Preparation",interviews.filter(i=>readiness(i)==="Pending Preparation").length],
    [CalendarCheck,"Ready for Interview",interviews.filter(i=>readiness(i)==="Ready for Interview").length],
    [ClipboardCheck,"Completed Interviews",interviews.filter(i=>readiness(i)==="Completed Interviews").length]
  ];
  return <section className="section-block int-workspace"><div className="container int-container">
    <header className="int-heading"><div><h1>{title}</h1><p>{subtitle}</p></div><button className="int-secondary" disabled={busy||loading} onClick={()=>run(load)}><RefreshCw size={16}/> Refresh</button></header>
    {error&&<div role="alert" className="int-error">{error} <button className="int-link" disabled={busy} onClick={()=>run(load)}>Refresh data</button></div>}
    {notice&&<div role="status" className="int-notice">{notice}</div>}
    {busy&&<div role="status" className="int-loading">Working… AI operations may take a few minutes.</div>}
    {loading?<div className="int-card"><Empty text="Loading your assigned interviews…"/></div>:!interviews.length?<div className="int-card"><Empty text="No candidates have been assigned to you yet."/></div>:activeTab==="int-interviews"?<div className="int-section">
      <div className="int-stats">{metrics.map(([Icon,label,count])=><div className="int-stat" key={label}><Icon size={20}/><strong>{count}</strong><span>{label}</span></div>)}</div>
      <div className="int-card int-section"><div className="int-card-heading"><div><h3>Assigned candidates</h3><p>{visible.length} of {interviews.length} candidates</p></div></div>
        <div className="int-filters"><Field label="Candidate ID"><div className="int-search"><Search size={17}/><input placeholder="Search Candidate ID" value={filters.search} onChange={e=>setFilters(f=>({...f,search:e.target.value}))}/></div></Field><Field label="Vacancy"><select value={filters.job} onChange={e=>setFilters(f=>({...f,job:e.target.value}))}><option value="">All vacancies</option>{roles.map(i=><option key={i.job_id} value={i.job_id}>{i.title}</option>)}</select></Field><Field label="Interview status"><select value={filters.status} onChange={e=>setFilters(f=>({...f,status:e.target.value}))}><option value="">All statuses</option>{metrics.slice(1).map(([,label])=><option key={label}>{label}</option>)}</select></Field><button className="int-secondary" onClick={()=>setFilters({search:"",job:"",status:""})}>Clear filters</button></div>
        <div className="int-table-scroll"><table className="int-table"><thead><tr>{["Candidate ID","Vacancy","CV screening","Preparation status","Assigned","Action"].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(i=><tr key={i.id} className={selected?.id===i.id?"selected":""}><td><strong>{i.candidate_code}</strong></td><td>{i.title}</td><td>{scoreText(i.cv_score,i.cv_max)}</td><td><Badge tone={i.security_blocked?"warning":readiness(i)==="Pending Preparation"?"neutral":"good"}>{i.security_blocked?"Security hold":readiness(i)==="Completed Interviews"?"Completed":readiness(i)}</Badge></td><td>{new Date(i.created_at).toLocaleDateString()}</td><td><button className="int-link" disabled={busy} onClick={()=>chooseCandidate(i)}>View Candidate <ArrowRight size={14}/></button></td></tr>)}</tbody></table>{!visible.length&&<Empty text="No assigned candidates match these filters."/>}</div>
      </div>
      {visibleSelected&&<div className="int-section"><Overview interview={visibleSelected}><Badge tone={readiness(visibleSelected)==="Ready for Interview"?"good":"neutral"}>{readiness(visibleSelected)}</Badge></Overview><SecurityNotice interview={visibleSelected}/>
      {visibleSelected.job_description&&<details className="int-card int-disclosure"><summary>Vacancy description</summary><p className="int-pre">{visibleSelected.job_description}</p></details>}
      <CvEvidence interview={visibleSelected}/>
      <div className="int-wrap"><button className="int-primary" onClick={()=>navigate("int-questions")}>View AI Questions <ArrowRight size={14}/></button></div></div>}
    </div>:<div className="int-section">
      <div className="int-card int-section"><div className="int-card-heading"><div><h3>Select an assigned candidate</h3><p>{questionsTab?"Review saved questions or prepare a new set.":assessmentTab?"Open a prepared assessment or resume your saved draft.":"Review the AI summary or a submitted assessment."}</p></div></div><div className="int-candidate-select">{ordered.map(i=><button type="button" key={i.id} className={`int-choice ${selected?.id===i.id?"active":""}`} disabled={busy} onClick={()=>chooseCandidate(i)}><strong>{i.candidate_code}</strong><span>{i.title}</span><Badge tone={assessmentStatus(i)==="Submitted"?"good":assessmentStatus(i)==="Preparation Required"?"warning":"neutral"}>{questionsTab?(i.questions_approved_at?(i.questions_mapped?"Approved":"Review required"):"Questions pending"):assessmentStatus(i)}</Badge></button>)}</div></div>
    </div>}
    {selected&&<div hidden={!questionsTab} className="int-tab-panel"><InterviewPreparation key={[selected.id,selected.interview_rubric_id,selected.question_revision].join("-")} interview={selected} busy={busy} run={run} load={load} navigate={navigate}/></div>}
    {selected&&<div hidden={!assessmentTab&&!reviewTab} className="int-tab-panel"><AssessmentPanel key={[selected.id,selected.interview_rubric_id,selected.question_revision,selected.assessment_draft?.revision,!!selected.scorecard].join("-")} mode={reviewTab?"review":"assessment"} interview={selected} busy={busy} run={run} load={load} navigate={navigate}/></div>}
  </div></section>;
}
