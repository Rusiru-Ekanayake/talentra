import React, { useState } from "react";
import { ShieldAlert, X, Inbox, CheckCircle2 } from "lucide-react";
import { REVIEW_LABELS, hasScreening, stageLabel } from "./pipelineData.js";

const dateTime = value => value ? new Date(value).toLocaleString("en-GB") : "Not recorded";
const Badge = ({ status }) => <span className={`pipeline-review-badge ${status}`}>{REVIEW_LABELS[status] || status}</span>;

export default function SecurityReviewTab({ flags, applications, filter, setFilter, applicationId, clearApplication, disabled, error, onReview }) {
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState("");
  const visible = flags.filter(f => (!applicationId || f.applicationId === applicationId) && (filter === "all" || f.status === filter));
  const selected = flags.find(f => f.id === selectedId);
  const app = selected && applications.find(a => a.id === selected.applicationId);
  const open = flag => {setSelectedId(flag.id);setReason("");};
  const review = async outcome => {
    if (await onReview(selected, outcome, reason.trim())) setReason("");
  };
  return <section role="tabpanel" className="pipeline-security">
    <div className="pipeline-security-heading"><div><h2>Security Review</h2><p>Review suspicious CV instructions before advancing candidates. A flag is not a recruitment decision.</p></div>
      <label className="pipeline-field">Review status<select value={filter} onChange={e => setFilter(e.target.value)}><option value="pending_review">Pending Review</option><option value="cleared">Cleared</option><option value="confirmed_concern">Confirmed Concern</option><option value="all">All Flags</option></select></label>
    </div>
    {applicationId && <div className="pipeline-notice">Showing flags for {applications.find(a => a.id === applicationId)?.candidateCode || "selected candidate"} <button className="pipeline-link" type="button" onClick={clearApplication}>Show all candidates</button></div>}
    <div className="pipeline-table-scroll"><table className="pipeline-table"><thead><tr>{["Candidate ID", "Vacancy", "Detected at", "Detection reason / excerpt", "Screening", "Review status", "Action"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
      {visible.map(flag => {const candidate = applications.find(a => a.id === flag.applicationId); return <tr key={flag.id}>
        <td><strong>{flag.candidateCode}</strong></td><td>{flag.vacancy}</td><td>{dateTime(flag.detectedAt)}</td>
        <td><div className="pipeline-flag-reason">{(flag.reasons || []).join("; ")}</div><p className="pipeline-excerpt-preview">{flag.excerpt || "Excerpt unavailable"}</p></td>
        <td>{candidate && hasScreening(candidate) ? "Screened" : "Not screened"}</td><td><Badge status={flag.status}/></td><td><button type="button" className="pipeline-link" onClick={() => open(flag)}>Review</button></td>
      </tr>;})}
    </tbody></table>{!visible.length && <div className="pipeline-empty pipeline-security-empty"><Inbox size={25}/>No security flags match this filter.</div>}</div>
    {selected && <div className="pipeline-overlay"><section role="dialog" aria-modal="true" aria-label="Security flag details" className="pipeline-dialog pipeline-review-dialog">
      <div className="pipeline-dialog-heading"><div><h2>{selected.candidateCode}</h2><p>{selected.vacancy} · {dateTime(selected.detectedAt)}</p></div><button type="button" className="pipeline-icon-button" aria-label="Close" onClick={() => setSelectedId(null)}><X size={20}/></button></div>
      <div className="pipeline-review-meta"><Badge status={selected.status}/><span>Stage: {app ? stageLabel(app) : selected.applicationStatus}</span></div>
      <div className="pipeline-review-section"><h3><ShieldAlert size={16}/> Detection reason</h3><ul>{(selected.reasons || []).map((r, i) => <li key={i}>{r}</li>)}</ul><h3>Flagged CV content</h3><pre className="pipeline-excerpt">{selected.excerpt || "Original excerpt unavailable."}</pre></div>
      <div className="pipeline-review-section"><h3>Screening evidence</h3>{app && hasScreening(app) ? <><strong>{app.aiScore} / {app.aiMaxScore} marks ({Math.round(app.aiScore / app.aiMaxScore * 100)}%)</strong><p>{app.aiSummary}</p>{(app.aiBreakdown || []).map((row, i) => <div key={row.criterionId || i} className="pipeline-evidence"><strong>{row.criterionName} · {row.awarded}/{row.maxPoints}</strong><p>{row.evidence || "No supporting evidence."}</p></div>)}</> : <p>No completed screening is available.</p>}</div>
      <div className="pipeline-review-section"><h3>Review history</h3>{selected.history?.length ? selected.history.map(entry => <div key={entry.id} className="pipeline-history"><Badge status={entry.outcome}/><strong>{entry.reviewer}</strong><span>{dateTime(entry.reviewedAt)}</span><p>{entry.reason}</p></div>) : <p>No human review has been recorded.</p>}</div>
      {selected.status !== "pending_review" && <p className="pipeline-muted"><CheckCircle2 size={14}/> Previous review recorded. A changed decision creates a new history entry.</p>}
      {error && <p role="alert" className="pipeline-error">{error} Close this dialog and refresh the data before retrying.</p>}
      <label className="pipeline-field">Review notes (required)<textarea rows={3} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} placeholder="Explain your decision." required/></label>
      <div className="pipeline-dialog-actions">
        <button type="button" className="pipeline-secondary" disabled={disabled || !reason.trim() || selected.status === "cleared"} onClick={() => review("cleared")}>Clear Flag</button>
        <button type="button" className="pipeline-primary" disabled={disabled || !reason.trim() || selected.status === "confirmed_concern"} onClick={() => review("confirmed_concern")}>Confirm Security Concern</button>
      </div>
    </section></div>}
  </section>;
}
