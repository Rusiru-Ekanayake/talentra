// Live HR dashboard: vacancy, applicant, shortlist and hire counts.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React from "react";
import { Briefcase, Users, Star, CheckCircle2 } from "lucide-react";

export default function DashboardTab({
  hiredThisMonthCount,
  setActiveTab,
  setViewingCandidateId,
  shortlistedCount,
  totalApplicantsCount,
  totalVacanciesCount,
}) {
  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div className="job-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#fdeef0",
              color: "#d90429",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Briefcase size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Total Vacancies</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{totalVacanciesCount}</div>
            <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>
              Active job openings created
            </div>
          </div>
        </div>

        <div className="job-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#fdeef0",
              color: "#d90429",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Users size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Total Applicants</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{totalApplicantsCount}</div>
            <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>
              Student applications received
            </div>
          </div>
        </div>

        <div className="job-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#fdeef0",
              color: "#d90429",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Star size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Shortlisted Candidates</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{shortlistedCount}</div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>
              Shortlisted by HR only
            </div>
          </div>
        </div>

        <div className="job-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#fdeef0",
              color: "#d90429",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Hired This Month</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{hiredThisMonthCount}</div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>
              Final hire (Hiring Mgr workflow next)
            </div>
          </div>
        </div>
      </div>

      <div className="job-card">
        <h2 className="job-title" style={{ marginBottom: 12 }}>Quick Actions</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <button
            type="button"
            className="job-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => {
              setViewingCandidateId(null);
              setActiveTab("hr-candidates");
            }}
          >
            <div style={{ fontWeight: 700, color: "#d90429", marginBottom: 4 }}>
              Review &amp; Shortlist Applicants →
            </div>
            <div className="step-desc">Inspect anonymous profiles, shortlist or reject</div>
          </button>

          <button
            type="button"
            className="job-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => setActiveTab("hr-rubric")}
          >
            <div style={{ fontWeight: 700, color: "#d90429", marginBottom: 4 }}>
              Build &amp; Save Job Rubrics →
            </div>
            <div className="step-desc">Configure criteria for AI CV scoring</div>
          </button>

          <button
            type="button"
            className="job-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => setActiveTab("hr-screening")}
          >
            <div style={{ fontWeight: 700, color: "#d90429", marginBottom: 4 }}>
              AI CV Screening &amp; Summary →
            </div>
            <div className="step-desc">Anonymise, scan CVs &amp; score with qwen3:4b</div>
          </button>
        </div>
      </div>
    </>
  );
}
