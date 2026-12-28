// Candidates directory: search/filter anonymised applicants, open a profile, shortlist or reject.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React from "react";
import { screeningStage } from "./recruitmentMetrics.js";
import { UserCheck, Eye, XCircle } from "lucide-react";

export default function CandidatesTab({
  candidateSearchQuery,
  candidateStatusFilter,
  currentUser,
  filteredApplications,
  handleOpenCandidateProfile,
  handleUpdateApplicationStatus,
  rbacNotice,
  safeJobs,
  setCandidateSearchQuery,
  setCandidateStatusFilter,
}) {
  return (
    <div className="job-card" style={{ padding: 26 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h2 className="job-title" style={{ fontSize: 20, marginBottom: 4 }}>
            Anonymised Applicants &amp; Shortlisting
          </h2>
          <p className="step-desc">
            Candidates are identified solely by Candidate ID. Open any profile to inspect AI match evidence, shortlist for interview, or reject.
          </p>
        </div>

        {/* Search & Status Filter */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Search CAND-2026-XXX or role..."
            value={candidateSearchQuery}
            onChange={(e) => setCandidateSearchQuery(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 13,
            }}
          />
          <select
            value={candidateStatusFilter}
            onChange={(e) => setCandidateStatusFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <option value="all">All Statuses</option>
            <option value="applied">Ready for Review</option>
            <option value="interview">Shortlisted / Interview</option>
            <option value="decision_pending">Awaiting final decision</option>
            <option value="offer">Offer</option>
            <option value="screened">Screened</option>
            <option value="rejected">Rejected</option>
            <option value="hired">Hired</option>
          </select>
        </div>
      </div>

      {rbacNotice && (
        <div
          style={{
            background: "#fdeef0",
            color: "#b91c1c",
            padding: "10px 14px",
            borderRadius: 8,
            marginBottom: 14,
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          {rbacNotice}
        </div>
      )}

      <div style={{ display: "grid", gap: 10 }}>
        {filteredApplications.map((app) => {
          const jobObj = safeJobs.find((j) => j.id === app.jobId);
          return (
            <div
              key={app.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                padding: 14,
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                background: "#ffffff",
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {app.candidateCode} •{" "}
                  <span style={{ color: "#64748b", fontWeight: 600 }}>
                    {jobObj ? jobObj.title : app.jobId}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  CV: {app.candidateCode}_CV.pdf • Status:{" "}
                  <strong style={{ textTransform: "capitalize" }}>{app.status==="decision_pending"?"Awaiting final decision":["interview","shortlisted"].includes(app.status)?"Shortlisted / Interview":screeningStage(app)}</strong> • Applied:{" "}
                  {app.appliedDate}
                  {typeof app.aiScore === "number" && (
                    <span style={{ color: "#d90429", fontWeight: 700 }}>
                      {" "}
                      • AI CV Score: {app.aiScore}/{app.aiMaxScore} (
                      {Math.round((app.aiScore / (app.aiMaxScore || 100)) * 100)}%)
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {/* View Anonymous Profile Button */}
                <button
                  type="button"
                  className="signin-btn"
                  style={{ padding: "7px 13px", fontSize: 13 }}
                  onClick={() => handleOpenCandidateProfile(app.id)}
                >
                  <Eye size={15} />
                  <span>View Profile</span>
                </button>

                {/* Shortlist Button */}
                {currentUser?.role === "hr" &&
                  (["applied","screened","shortlisted"].includes(app.status) || (app.status==="interview"&&!app.hasInterview)) && (
                    <button
                      type="button"
                      className="btn-red"
                      style={{ padding: "7px 14px", fontSize: 13 }}
                      onClick={() =>
                        handleUpdateApplicationStatus(app.id, "interview")
                      }
                    >
                      <UserCheck size={15} />
                      <span>Shortlist for Interview</span>
                    </button>
                  )}

                {/* Reject Button */}
                {currentUser?.role === "hr" &&
                  ["applied","screened","shortlisted"].includes(app.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateApplicationStatus(app.id, "rejected")
                      }
                      style={{
                        background: "#ffffff",
                        border: "1px solid #fecdd3",
                        color: "#b91c1c",
                        padding: "7px 12px",
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: 13,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        cursor: "pointer",
                      }}
                    >
                      <XCircle size={15} />
                      <span>Reject</span>
                    </button>
                  )}

                {app.status === "interview" && app.hasInterview && (
                  <span
                    style={{
                      background: "#dcfce7",
                      color: "#15803d",
                      padding: "5px 12px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    Sent to interviewer
                  </span>
                )}

                {app.status === "rejected" && (
                  <span
                    style={{
                      background: "#fee2e2",
                      color: "#b91c1c",
                      padding: "5px 12px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    Rejected
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
