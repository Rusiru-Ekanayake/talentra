import React, { useEffect, useState } from "react";
import { Users, CalendarDays, UserCheck, ShieldAlert, Search, MoreHorizontal, Inbox, RefreshCw, X, ArrowRight } from "lucide-react";
import { api } from "../../services/api";
import { screeningStage } from "./recruitmentMetrics.js";
import { STAGES, REVIEW_LABELS, hasScreening, hasBlockingSecurity, canShortlist, canReject, missingAssignment, canAssignMissing, jobFor, scorePercent, filterApplications, pipelineSummary, interviewProgress } from "./pipelineData.js";
import SecurityReviewTab from "./SecurityReviewTab.jsx";
import "../../styles/pipeline.css";

const EMPTY_FILTERS = { search: "", vacancy: "", department: "", security: "" };
export function ScoreDisplay({ app }) {
  const percent = scorePercent(app);
  if (percent === null) return <span className="pipeline-muted">Not screened</span>;
  return <div className="pipeline-score">
    <div className="pipeline-score-label"><span>{app.aiScore} / {app.aiMaxScore} marks</span><strong>{percent}%</strong></div>
    <div className="pipeline-score-track"><div style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></div>
  </div>;
}

function CandidateCard({ app, jobs, busy, disabled, onProfile, onScan, onMove, onReject, onSecurity }) {
  const stage = screeningStage(app);
  const flagged = (app.securityFlags || []).length > 0;
  const blocked = hasBlockingSecurity(app);
  const inInterview = ["shortlisted", "interview"].includes(stage);
  return <article className="pipeline-candidate">
    <div className="pipeline-candidate-top">
      <strong>{app.candidateCode}</strong>
      {flagged && <button type="button" className={`pipeline-flag-icon ${blocked ? "pending" : "cleared"}`} onClick={() => onSecurity(app.id)} title={blocked ? "Security review required" : "Security flag cleared"} aria-label={`Security review for ${app.candidateCode}`}><ShieldAlert size={16}/></button>}
    </div>
    <p className="pipeline-vacancy">{jobFor(app, jobs).title}</p>
    <ScoreDisplay app={app} />
    {app.assignedInterviewer && <div className="pipeline-assignment"><UserCheck size={14}/><span>{app.assignedInterviewer}</span></div>}
    {inInterview && <div className="pipeline-muted">{interviewProgress(app)}</div>}
    {stage === "decision_pending" && <div className="pipeline-muted">Hiring manager reviewing</div>}
    {stage === "offer" && <div className="pipeline-muted">Offer issued</div>}
    {stage === "hired" && <div className="pipeline-muted">Recruitment completed</div>}
    {stage === "rejected" && <div className="pipeline-decision">
      {app.latestDecision?.reason || "Recruitment closed"}
      {app.latestDecision?.decidedBy && <span>Decision by {app.latestDecision.decidedBy}</span>}
    </div>}
    {blocked && <span className="pipeline-hold">Security review required</span>}
    <div className="pipeline-candidate-actions">
      <button type="button" className="pipeline-link" onClick={() => onProfile(app.id, "summary")}>View profile</button>
      <details className="pipeline-menu">
        <summary aria-label={`Actions for ${app.candidateCode}`}><MoreHorizontal size={19}/></summary>
        <div className="pipeline-menu-options">
          {stage === "applied" && <button type="button" onClick={() => onProfile(app.id, "summary")}>View application</button>}
          {(["applied", "screened"].includes(stage) || missingAssignment(app)) && !hasScreening(app) && <button type="button" disabled={disabled} onClick={() => onScan(app)}>{busy === app.id ? "Screening…" : "Screen CV"}</button>}
          {hasScreening(app) && <button type="button" onClick={() => onProfile(app.id, "breakdown")}>View screening evidence</button>}
          {canShortlist(app) && <button type="button" disabled={disabled} onClick={() => onMove(app.id, "interview")}>Shortlist for interview</button>}
          {canReject(app) && <button type="button" disabled={disabled} onClick={() => onReject(app)}>Reject with reason</button>}
          {canAssignMissing(app) && <button type="button" disabled={disabled} onClick={() => onMove(app.id, "interview")}>Assign missing interviewer</button>}
          {inInterview && <button type="button" onClick={() => onProfile(app.id, "journey")}>View interview progress</button>}
          {["decision_pending", "offer", "hired", "rejected"].includes(stage) && <button type="button" onClick={() => onProfile(app.id, "journey")}>View recruitment status</button>}
          {flagged && <button type="button" onClick={() => onSecurity(app.id)}>Review security flags</button>}
        </div>
      </details>
    </div>
  </article>;
}
export default function PipelineTab({ applications = [], jobs = [], onMove, onScan, onProfile, onRefresh, notice }) {
  const [tab, setTab] = useState("pipeline");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [flags, setFlags] = useState([]);
  const [securityFilter, setSecurityFilter] = useState("pending_review");
  const [securityApp, setSecurityApp] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const [, result] = await Promise.all([onRefresh(), api.listSecurityFlags()]);
      setFlags(result);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);
  const run = async (id, action) => {
    setBusy(id); setError("");
    let failure = "";
    try { return await action(); }
    catch (err) { failure = err.message; return null; }
    finally { await refresh(); if (failure) setError(failure); setBusy(null); }
  };
  const visible = filterApplications(applications, jobs, filters);
  const counts = pipelineSummary(visible);
  const pending = applications.reduce((total, a) => total + (a.securityFlags || []).filter(f => f.status === "pending_review").length, 0);
  const vacancyOptions = new Map(jobs.map(j => [j.id, j.title]));
  applications.forEach(a => vacancyOptions.set(a.jobId, jobFor(a, jobs).title));
  const departments = [...new Set([...jobs.map(j => j.department), ...applications.map(a => jobFor(a, jobs).department)].filter(Boolean))].sort();
  const changeFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const openSecurity = id => { setSecurityApp(id); setSecurityFilter("all"); setTab("security"); };
  const disabled = Boolean(busy) || loading || Boolean(error);
  return <section className="pipeline-page">
    <header className="pipeline-heading"><div><h1>Recruitment Pipeline</h1><p>Monitor and manage candidates throughout the recruitment process.</p></div>
      <button type="button" className="pipeline-secondary" disabled={loading || Boolean(busy)} onClick={refresh}><RefreshCw size={15}/> Refresh</button></header>
    <div className="pipeline-stats">
      {[[Users, "Total Applications", counts.total], [CalendarDays, "In Interview", counts.interview], [UserCheck, "Hired", counts.hired], [ShieldAlert, "Security Flags", counts.flags]].map(([Icon, label, count]) => <div key={label} className="pipeline-stat"><Icon size={19} className={label === "Security Flags" ? "pipeline-warning" : ""}/><strong>{count}</strong><span>{label}</span></div>)}
    </div>
    <div className="pipeline-tabs" role="tablist" aria-label="Recruitment views">
      <button type="button" role="tab" aria-selected={tab === "pipeline"} onClick={() => setTab("pipeline")}>Recruitment Pipeline</button>
      <button type="button" role="tab" aria-selected={tab === "security"} onClick={() => {setSecurityApp("");setSecurityFilter("pending_review");setTab("security");}}>Security Review <span className="pipeline-count">{pending}</span></button>
    </div>
    {notice && <p className="pipeline-notice" role="status">{notice}</p>}
    {error && <p className="pipeline-error" role="alert">{error} <button type="button" className="pipeline-link" onClick={refresh}>Retry</button></p>}
    {loading && <p className="pipeline-muted" role="status">Refreshing recruitment data…</p>}
    {tab === "pipeline" ? <div role="tabpanel" className="pipeline-panel">
      <div className="pipeline-filters">
        <label className="pipeline-search"><span>Candidate ID</span><div><Search size={16}/><input placeholder="Search Candidate ID" value={filters.search} onChange={e => changeFilter("search", e.target.value)}/></div></label>
        <label><span>Vacancy</span><select value={filters.vacancy} onChange={e => changeFilter("vacancy", e.target.value)}><option value="">All vacancies</option>{[...vacancyOptions].map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <label><span>Department</span><select value={filters.department} onChange={e => changeFilter("department", e.target.value)}><option value="">All departments</option>{departments.map(d => <option key={d}>{d}</option>)}</select></label>
        <label><span>Security status</span><select value={filters.security} onChange={e => changeFilter("security", e.target.value)}><option value="">All applications</option><option value="any">Flagged</option><option value="none">No flags</option>{Object.entries(REVIEW_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button type="button" className="pipeline-secondary" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</button>
      </div>
      <div className="pipeline-board-info"><span>{visible.length} {visible.length === 1 ? "application" : "applications"}</span><span>Scroll to see all seven stages <ArrowRight size={13}/></span></div>
      <div className="pipeline-board" tabIndex={0} aria-label="Recruitment stages, scroll horizontally">
        {STAGES.map(stage => { const apps = visible.filter(a => stage.values.includes(screeningStage(a))); return <section key={stage.label} className="pipeline-column" style={{ "--stage-color": stage.color }}>
          <div className="pipeline-column-title"><h2>{stage.label}</h2><span>{apps.length}</span></div>
          {apps.length ? apps.map(app => <CandidateCard key={app.id} app={app} jobs={jobs} busy={busy} disabled={disabled} onProfile={onProfile} onScan={a => run(a.id, () => onScan(a))} onMove={(id, status) => run(id, () => onMove(id, status))} onReject={a => {setRejecting(a);setReason("");}} onSecurity={openSecurity}/>) : <div className="pipeline-empty"><Inbox size={22}/><span>No candidates</span></div>}
        </section>; })}
      </div>
    </div> : <SecurityReviewTab flags={flags} applications={applications} filter={securityFilter} setFilter={setSecurityFilter} applicationId={securityApp} clearApplication={() => setSecurityApp("")} disabled={disabled} error={error} onReview={(flag, outcome, reason) => run(flag.id, () => api.reviewSecurityFlag(flag.id, outcome, flag.status, reason))}/>}
    {rejecting && <div className="pipeline-overlay"><section role="dialog" aria-modal="true" aria-label="Reject candidate" className="pipeline-dialog">
      <div className="pipeline-dialog-heading"><h2>Reject {rejecting.candidateCode}</h2><button type="button" className="pipeline-icon-button" aria-label="Close" disabled={Boolean(busy)} onClick={() => setRejecting(null)}><X size={20}/></button></div>
      {error && <p className="pipeline-error" role="alert">{error} <button type="button" className="pipeline-link" onClick={refresh}>Refresh data</button></p>}
      {notice && <p role="status">{notice}</p>}
      <p>Record the recruitment reason. This decision will be audited and the candidate will receive a status update.</p>
      <label className="pipeline-field">Reason<textarea autoFocus rows={4} value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} placeholder="Enter the reason for rejection" required/></label>
      <div className="pipeline-dialog-actions"><button type="button" className="pipeline-secondary" disabled={Boolean(busy)} onClick={() => setRejecting(null)}>Cancel</button><button type="button" className="pipeline-primary" disabled={!reason.trim() || disabled} onClick={async () => {if (await run(rejecting.id, () => onMove(rejecting.id, "rejected", reason.trim()))) setRejecting(null);}}>Confirm rejection</button></div>
    </section></div>}
  </section>;
}
