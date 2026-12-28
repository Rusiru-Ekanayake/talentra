// AI blind CV screening: scan one CV or all CVs for a role and show ranked, evidence-based results.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React from "react";
import { Users, Sparkles, Eye } from "lucide-react";

export default function ScreeningTab({
  activeRubric,
  aiSummaryResult,
  applicantsForSelectedJob,
  batchAiResults,
  handleOpenCandidateProfile,
  handleScanAllCvsForRole,
  handleScanSingleCv,
  isScanningAi,
  jobOptions,
  safeCriteria,
  selectedApplicantId,
  selectedJobId,
  setActiveTab,
  setAiSummaryResult,
  setBatchAiResults,
  setSelectedApplicantId,
  setSelectedJobId,
  totalPoints,
}) {
  return (
    <div className="job-card" style={{ padding: 26 }}>
      <h2 className="job-title" style={{ fontSize: 20, marginBottom: 6 }}>
        AI Blind CV Screening &amp; Rubric Score
      </h2>
      <p className="step-desc" style={{ marginBottom: 16 }}>
        Candidates are shown by anonymous Candidate ID. The backend anonymises CV content, and AI extracts evidence against the published{" "}
        <strong>{activeRubric.jobTitle}</strong> criteria ({safeCriteria.length} criteria, {totalPoints} pts), and generates a summary.
      </p>

      {!safeCriteria.length && <p role="status" className="step-desc">Publish the reviewed job skills in the Rubric Builder before running CV screening.</p>}
      {safeCriteria.length > 0 && totalPoints !== 100 && <p role="status" className="step-desc">The published rubric must total 100 marks. Rebalance and publish it in the Rubric Builder before screening.</p>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 20 }}>
        <select
          value={selectedJobId}
          onChange={(e) => {
            setSelectedJobId(e.target.value);
            setSelectedApplicantId("");
            setAiSummaryResult(null);
            setBatchAiResults([]);
          }}
          style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #cbd5e1", fontWeight: 600 }}
        >
          {jobOptions.map((job) => (
            <option key={job.id} value={job.id}>
              {job.title} Rubric
            </option>
          ))}
        </select>

        <select
          value={selectedApplicantId}
          onChange={(e) => {
            setSelectedApplicantId(e.target.value);
            setAiSummaryResult(null);
          }}
          style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #cbd5e1", fontWeight: 600 }}
        >
          {applicantsForSelectedJob.length > 0 ? (
            applicantsForSelectedJob.map((app) => (
              <option key={app.id} value={app.id}>
                {app.candidateCode} ({app.candidateCode}_CV.pdf)
              </option>
            ))
          ) : (
            <option value="">No CVs uploaded for this role yet</option>
          )}
        </select>

        <button
          type="button"
          className="btn-red"
          onClick={handleScanSingleCv}
          disabled={isScanningAi || safeCriteria.length === 0 || totalPoints !== 100 || applicantsForSelectedJob.length === 0}
        >
          <Sparkles size={16} />
          <span>{isScanningAi ? "AI Scanning..." : "Scan Selected CV"}</span>
        </button>

        <button
          type="button"
          className="btn-outline-red"
          onClick={handleScanAllCvsForRole}
          disabled={isScanningAi || safeCriteria.length === 0 || totalPoints !== 100 || applicantsForSelectedJob.length === 0}
        >
          <Users size={16} />
          <span>Scan All CVs ({applicantsForSelectedJob.length})</span>
        </button>
      </div>

      {aiSummaryResult && (
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 20, background: "#ffffff" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#d90429" }}>
                {aiSummaryResult.jobTitle} • Rubric {aiSummaryResult.rubricVersion} • {aiSummaryResult.engine}
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>
                {aiSummaryResult.candidateCode}{" "}
                <span style={{ fontSize: 13, fontWeight: 600, color: "#64748b" }}>
                  ({aiSummaryResult.cvFileName})
                </span>
              </h3>
            </div>
            <div
              style={{
                background: "#fdeef0",
                color: "#d90429",
                padding: "8px 14px",
                borderRadius: 10,
                fontWeight: 800,
              }}
            >
              Final Score: {aiSummaryResult.score} / {aiSummaryResult.maxScore}
            </div>
          </div>

          <p
            style={{
              background: "#f8fafc",
              padding: 12,
              borderRadius: 8,
              fontSize: 14,
              marginBottom: 14,
            }}
          >
            <strong>AI Summary:</strong> {aiSummaryResult.summary}
          </p>

          {aiSummaryResult.breakdown.map((item) => (
            <div key={item.criterionName} style={{ padding: "10px 0", borderTop: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 14 }}>
                <span>{item.criterionName}</span>
                <span>
                  {item.awarded} / {item.maxPoints} pts
                </span>
              </div>
              <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>{item.evidence}</div>
            </div>
          ))}
        </div>
      )}

      {batchAiResults.length > 0 && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Ranked AI Screening Results ({batchAiResults.length} Anonymised CVs)
          </div>
          {batchAiResults.map((res, rankIdx) => (
            <div
              key={res.candidateCode}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                padding: 16,
                background: "#ffffff",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ fontWeight: 800, fontSize: 16 }}>
                  #{rankIdx + 1} • {res.candidateCode}{" "}
                  <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>
                    ({res.cvFileName})
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    className="signin-btn"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => {
                      handleOpenCandidateProfile(res.applicationId);
                      setActiveTab("hr-candidates");
                    }}
                  >
                    <Eye size={13} />
                    <span>View Profile</span>
                  </button>
                  <span
                    style={{
                      background: "#fdeef0",
                      color: "#d90429",
                      padding: "5px 12px",
                      borderRadius: 999,
                      fontWeight: 800,
                      fontSize: 13,
                    }}
                  >
                    {res.score} / {res.maxScore}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "#334155", margin: 0 }}>{res.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
