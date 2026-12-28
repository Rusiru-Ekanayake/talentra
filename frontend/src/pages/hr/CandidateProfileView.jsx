// Anonymous candidate profile: match score, AI summary, score breakdown, 'Why This Score?' evidence, HR notes and the decision bar.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React, { useState } from "react";
import { Users, CheckCircle2, Sparkles, UserCheck, X, ShieldCheck, ArrowLeft, Bookmark, XCircle, ArrowRight, FileText, Search, BarChart3, Clock } from "lucide-react";
import { EvidenceBadge } from "./hrHelpers";
import { screeningStage } from "./recruitmentMetrics.js";
import { canShortlist, canReject, hasBlockingSecurity } from "./pipelineData.js";

export default function CandidateProfileView({
  extractedSkillTags,
  handleOverrideMark,
  handleSaveHrNote,
  handleUpdateApplicationStatus,
  hasBeenAiScreened,
  highlightedEvidence,
  hrNoteDraft,
  isScanningAi,
  matchLabel,
  matchPercentage,
  matchRingColor,
  profileBreakdown,
  profileSubTab,
  profileTotalMax,
  profileTotalScore,
  rbacNotice,
  runAiScreenForApplication,
  setHighlightedEvidence,
  setHrNoteDraft,
  setProfileSubTab,
  setShowAnonymisedCvModal,
  setViewingCandidateId,
  showAnonymisedCvModal,
  viewedCandidate,
  viewedJobObj,
  viewedRubric,
}) {
  const [overrideCriterionId, setOverrideCriterionId] = useState(null);
  const actualStage = screeningStage(viewedCandidate);
  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Top Back Link */}
      <div>
        <button
          type="button"
          onClick={() => setViewingCandidateId(null)}
          style={{
            background: "none",
            border: "none",
            color: "#d90429",
            fontWeight: 700,
            fontSize: 14,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            cursor: "pointer",
            padding: 0,
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Candidates</span>
        </button>
      </div>

      {rbacNotice && (
        <div
          style={{
            background: "#fdeef0",
            color: "#b91c1c",
            padding: "10px 14px",
            borderRadius: 8,
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          {rbacNotice}
        </div>
      )}

      {/* Candidate Hero Banner Card */}
      <div
        className="job-card"
        style={{
          padding: 24,
          background: "linear-gradient(135deg, #ffffff 65%, #fff5f6 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 20,
        }}
      >
        {/* Left: Anonymous Avatar + Candidate ID */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              background: "#e2e8f0",
              color: "#64748b",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            <Users size={30} />
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h2 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>
                {viewedCandidate.candidateCode}
              </h2>
              <span
                style={{
                  background: hasBeenAiScreened ? "#fdeef0" : "#f1f5f9",
                  color: hasBeenAiScreened ? "#d90429" : "#475569",
                  border: `1px solid ${hasBeenAiScreened ? "#fecdd3" : "#cbd5e1"}`,
                  padding: "3px 10px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {hasBeenAiScreened ? (viewedCandidate.aiEngine === "Keyword fallback" ? "Fallback Screened" : "AI Screened") : "Awaiting AI Scan"}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                color: "#475569",
                fontSize: 13,
                marginTop: 6,
                flexWrap: "wrap",
              }}
            >
              <ShieldCheck size={15} color="#64748b" />
              <span>Anonymous Profile</span>
              <span>•</span>
              <span>
                Applied for <strong>{viewedJobObj?.title || viewedCandidate.jobTitle || viewedCandidate.jobId}</strong>
              </span>
              <span>•</span>
              <span>{viewedCandidate.appliedDate}</span>
            </div>
          </div>
        </div>

        {/* Right: Circular Match Score Ring + Add to Shortlist Button */}
        <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 66,
                height: 66,
                borderRadius: "50%",
                background: `conic-gradient(${matchRingColor} ${matchPercentage * 3.6}deg, #e2e8f0 0deg)`,
                display: "grid",
                placeItems: "center",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 800,
                  fontSize: 15,
                  color: "#0f172a",
                }}
              >
                {hasBeenAiScreened ? `${matchPercentage}%` : "—"}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                Match Score
              </div>
              <span
                style={{
                  display: "inline-block",
                  marginTop: 3,
                  background: hasBeenAiScreened ? "#dcfce7" : "#f1f5f9",
                  color: hasBeenAiScreened ? "#15803d" : "#475569",
                  padding: "2px 10px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {matchLabel}
              </span>
            </div>
          </div>

          {canShortlist(viewedCandidate) ? (
            <button type="button" className="btn-red" onClick={()=>handleUpdateApplicationStatus(viewedCandidate.id,"interview")}>
              <UserCheck size={15}/> <span>Shortlist for Interview</span>
            </button>
          ) : (
            <span style={{fontWeight:700,color:"#15803d"}}>{viewedCandidate.status==="interview"?"Sent to interviewer":viewedCandidate.status==="decision_pending"?"Awaiting final decision":viewedCandidate.status}</span>
          )}
        </div>
      </div>

      {viewedCandidate.assignedInterviewer && <p className="step-desc">Assigned interviewer: <strong>{viewedCandidate.assignedInterviewer}</strong> · {viewedCandidate.scorecardSubmitted ? "Scorecard submitted" : viewedCandidate.questionsApproved ? "Questions prepared" : "Interview assigned"}</p>}
      {viewedCandidate.status === "rejected" && viewedCandidate.latestDecision && <p className="step-desc">Rejection reason: {viewedCandidate.latestDecision.reason} · {viewedCandidate.latestDecision.decidedBy}</p>}
      {hasBlockingSecurity(viewedCandidate) && <p role="status" style={{color:"#92400e",background:"#fff4e5",padding:12,borderRadius:8}}>Security review required. Review the flagged CV in the Recruitment Pipeline before advancing this candidate.</p>}
      {/* Sub-Navigation Tabs: Summary | Score Breakdown | Recruitment Journey */}
      <div
        style={{
          display: "flex",
          gap: 24,
          borderBottom: "1px solid #e2e8f0",
          paddingBottom: 0,
        }}
      >
        {[
          { key: "summary", label: "Summary" },
          { key: "breakdown", label: "Score Breakdown" },
          { key: "journey", label: "Recruitment Journey" },
        ].map((tab) => {
          const active = profileSubTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setProfileSubTab(tab.key)}
              style={{
                background: "none",
                border: "none",
                borderBottom: active ? "3px solid #d90429" : "3px solid transparent",
                color: active ? "#d90429" : "#475569",
                fontWeight: active ? 700 : 600,
                fontSize: 14,
                padding: "10px 4px",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: SUMMARY (2-Column Layout Matching Mockup) */}
      {profileSubTab === "summary" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
            gap: 18,
            alignItems: "start",
          }}
        >
          {/* Left Column: AI Summary Card + Score Breakdown Card */}
          <div style={{ display: "grid", gap: 18 }}>
            {/* AI Summary Card */}
            <div className="job-card" style={{ padding: 22 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Sparkles size={18} color="#7c3aed" />
                  <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>AI Summary</h3>
                </div>

                <span
                  style={{
                    background: hasBeenAiScreened ? "#dcfce7" : "#fef3c7",
                    color: hasBeenAiScreened ? "#15803d" : "#b45309",
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <CheckCircle2 size={13} />
                  <span>{hasBeenAiScreened ? (viewedCandidate.aiEngine || "Screened") : "Not Screened"}</span>
                </span>
              </div>

              <p style={{ fontSize: 14, lineHeight: 1.6, color: "#1e293b", marginBottom: 14 }}>
                {viewedCandidate.aiSummary ||
                  `No AI summary generated yet for ${viewedCandidate.candidateCode}. Run qwen3:4b screening to generate an unbiased rubric summary.`}
              </p>

              {extractedSkillTags.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                  {extractedSkillTags.map((skill) => (
                    <span
                      key={skill}
                      style={{
                        background: "#f1f5f9",
                        color: "#334155",
                        padding: "4px 12px",
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn-red"
                style={{ padding: "7px 14px", fontSize: 12 }}
                disabled={isScanningAi}
                onClick={() => runAiScreenForApplication(viewedCandidate)}
              >
                <Sparkles size={14} />
                <span>
                  {isScanningAi
                    ? "Scanning with qwen3:4b..."
                    : hasBeenAiScreened
                    ? "Re-run AI Evaluation"
                    : "Run AI Screen Now (qwen3:4b)"}
                </span>
              </button>
            </div>

            {/* Score Breakdown Progress Bars Card */}
            <div className="job-card" style={{ padding: 22 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <BarChart3 size={18} color="#d90429" />
                <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Score Breakdown</h3>
              </div>

              <div style={{ display: "grid", gap: 12 }}>
                {profileBreakdown.map((item) => {
                  const pctBar =
                    item.maxPoints > 0
                      ? Math.min(100, Math.round((item.awarded / item.maxPoints) * 100))
                      : 0;
                  return (
                    <div
                      key={item.criterionName}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1.4fr 1fr auto",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}>
                        {item.criterionName}
                      </span>

                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: "#f1f5f9",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pctBar}%`,
                            height: "100%",
                            background: "#d90429",
                            borderRadius: 999,
                          }}
                        />
                      </div>

                      <span style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                        {item.awarded} / {item.maxPoints}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  marginTop: 18,
                  paddingTop: 14,
                  borderTop: "1px solid #e2e8f0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontWeight: 800, fontSize: 16 }}>Total Score</span>
                <span style={{ fontSize: 18, fontWeight: 800 }}>
                  <strong style={{ fontSize: 22 }}>{profileTotalScore}</strong> /{" "}
                  {profileTotalMax}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: "Why This Score?" Evidence Card */}
          <div
            style={{
              background: "#fff5f6",
              border: "1px solid #fecdd3",
              borderRadius: 14,
              padding: 22,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Search size={18} color="#d90429" />
              <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Why This Score?</h3>
            </div>
            <p style={{ fontSize: 13, color: "#64748b", marginBottom: 16 }}>
              Here&apos;s the evidence behind the summary and score:
            </p>

            <div style={{ display: "grid", gap: 12 }}>
              {profileBreakdown.map((item) => (
                <div
                  key={item.criterionName}
                  style={{
                    paddingBottom: 12,
                    borderBottom: "1px solid #ffe4e6",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <CheckCircle2
                      size={18}
                      color={item.awarded > 0 ? "#16a34a" : "#94a3b8"}
                      style={{ marginTop: 2, flexShrink: 0 }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                        {item.criterionName} – {item.awarded}/{item.maxPoints}
                        <EvidenceBadge status={item.evidenceStatus} />
                      </div>
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>
                        {item.evidence || "No supporting evidence found in the CV."}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setHighlightedEvidence(item.evidence);
                      setShowAnonymisedCvModal(true);
                    }}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 999,
                      padding: "5px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#334155",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    View in CV →
                  </button>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 18, textAlign: "center" }}>
              <button
                type="button"
                onClick={() => {
                  setHighlightedEvidence("");
                  setShowAnonymisedCvModal(true);
                }}
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: "9px 18px",
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#0f172a",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                }}
              >
                <FileText size={15} />
                <span>View Anonymised CV ({viewedCandidate.candidateCode}_CV.pdf)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: DETAILED SCORE BREAKDOWN TABLE */}
      {profileSubTab === "breakdown" && (
        <div className="job-card" style={{ padding: 22 }}>
          <h3 className="job-title" style={{ marginBottom: 12 }}>
            Rubric Evaluation Breakdown ({viewedRubric?.jobTitle})
          </h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                  <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>Criterion</th>
                  <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>Awarded</th>
                  <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>Max Points</th>
                  <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>AI Evidence</th>
                  <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>HR Review</th>
                </tr>
              </thead>
              <tbody>
                {profileBreakdown.map((row) => (
                  <tr key={row.criterionId ?? row.criterionName}>
                    <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", fontWeight: 700 }}>
                      {row.criterionName}
                    </td>
                    <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", color: "#d90429", fontWeight: 700 }}>
                      {row.awarded} pts
                      {row.hrOverride != null && <div style={{ fontSize: 11, color: "#475569" }}>HR adjusted · AI: {row.aiAwarded} pts</div>}
                    </td>
                    <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>
                      {row.maxPoints} pts
                    </td>
                    <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", color: "#475569" }}>
                      {row.evidence || "No supporting evidence found."}
                      <EvidenceBadge status={row.evidenceStatus} />
                    </td>
                    <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", minWidth: 160 }}>
                      {hasBeenAiScreened && row.criterionId != null && (
                        overrideCriterionId === row.criterionId ? (
                          <MarkOverrideForm
                            key={row.criterionId}
                            row={row}
                            disabled={isScanningAi}
                            onSave={(points, reason) => handleOverrideMark(viewedCandidate.id, row.criterionId, points, reason)}
                            onClose={() => setOverrideCriterionId(null)}
                          />
                        ) : (
                          <button type="button" className="view-role-btn"
                            disabled={isScanningAi || overrideCriterionId !== null}
                            onClick={() => setOverrideCriterionId(row.criterionId)}>
                            {row.hrOverride == null ? "Override mark" : "Edit override"}
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: RECRUITMENT JOURNEY & HR NOTES */}
      {profileSubTab === "journey" && (
        <div className="job-card" style={{ padding: 22 }}>
          <h3 className="job-title" style={{ marginBottom: 14 }}>
            Recruitment Journey — {viewedCandidate.candidateCode}
          </h3>

          <div style={{ display: "grid", gap: 12, marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <CheckCircle2 size={18} color="#16a34a" />
              <span>
                <strong>Application Submitted &amp; Anonymised ID Issued:</strong>{" "}
                {viewedCandidate.appliedDate} ({viewedCandidate.candidateCode})
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              {hasBeenAiScreened ? (
                <CheckCircle2 size={18} color="#16a34a" />
              ) : (
                <Clock size={18} color="#94a3b8" />
              )}
              <span>
                <strong>AI Rubric Screening:</strong>{" "}
                {hasBeenAiScreened
                  ? `Scored ${profileTotalScore}/${profileTotalMax} (${matchPercentage}%) via ${viewedCandidate.aiEngine || "AI"}`
                  : "Pending AI CV Scan"}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <CheckCircle2 size={18} color="#d90429" />
              <span>
                <strong>Current Stage:</strong>{" "}
                <span style={{ textTransform: "capitalize", fontWeight: 700 }}>
                  {actualStage}
                </span>
                {actualStage === viewedCandidate.status && viewedCandidate.statusUpdatedAt ? ` (Updated ${viewedCandidate.statusUpdatedAt})` : ""}
              </span>
            </div>
          </div>

          {/* HR Private Notes */}
          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
              HR Evaluation Notes
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={hrNoteDraft}
                onChange={(e) => setHrNoteDraft(e.target.value)}
                placeholder="Add an objective HR note for this candidate..."
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                }}
              />
              <button
                type="button"
                className="btn-red"
                style={{ padding: "8px 14px", fontSize: 13 }}
                onClick={() => handleSaveHrNote(viewedCandidate.id)}
              >
                Save Note
              </button>
            </div>

            {(viewedCandidate.hrNotes || []).map((note) => (
              <div
                key={note.id}
                style={{
                  padding: "8px 12px",
                  background: "#f8fafc",
                  borderRadius: 8,
                  fontSize: 13,
                  marginBottom: 6,
                }}
              >
                <strong>{note.author}</strong>{" "}
                <span style={{ color: "#64748b", fontSize: 11 }}>({note.timestamp})</span>:{" "}
                {note.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANONYMISED CV MODAL / DRAWER */}
      {showAnonymisedCvModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "grid",
            placeItems: "center",
            padding: 20,
            zIndex: 60,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 14,
              maxWidth: 640,
              width: "100%",
              padding: 24,
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#d90429" }}>
                  Blind Hiring Protected Document
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>
                  {viewedCandidate.candidateCode}_CV.pdf
                </h3>
              </div>
              <button
                type="button"
                className="signin-btn"
                onClick={() => setShowAnonymisedCvModal(false)}
              >
                <X size={16} />
                <span>Close</span>
              </button>
            </div>

            {highlightedEvidence && (
              <div
                style={{
                  background: "#fff3f5",
                  border: "1px solid #fecdd3",
                  padding: "10px 12px",
                  borderRadius: 8,
                  fontSize: 13,
                  marginBottom: 12,
                }}
              >
                <strong>Highlighted Rubric Evidence:</strong> {highlightedEvidence}
              </div>
            )}

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                padding: 16,
                fontSize: 14,
                lineHeight: 1.65,
                color: "#1e293b",
                whiteSpace: "pre-wrap",
                maxHeight: 320,
                overflowY: "auto",
              }}
            >
              {viewedCandidate.anonymisedCvText ||
                
                `[${viewedCandidate.candidateCode}] Anonymised CV content ready for screening.`}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM ACTION BAR: Status + Reject + Shortlist / Move to Interview */}
      <div
        className="job-card"
        style={{
          padding: "16px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: "#475569" }}>Status:</span>
          <span
            style={{
              background:
                viewedCandidate.status === "rejected"
                  ? "#fee2e2"
                  : viewedCandidate.status === "shortlisted" ||
                    viewedCandidate.status === "interview"
                  ? "#dcfce7"
                  : "#f1f5f9",
              color:
                viewedCandidate.status === "rejected"
                  ? "#b91c1c"
                  : viewedCandidate.status === "shortlisted" ||
                    viewedCandidate.status === "interview"
                  ? "#15803d"
                  : "#0f172a",
              padding: "5px 14px",
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 700,
              textTransform: "capitalize",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <CheckCircle2 size={14} />
            <span>
              {actualStage === "applied"
                ? "Ready for Review"
                : actualStage==="decision_pending"?"Awaiting final decision":actualStage==="interview"?"Shortlisted / Interview":actualStage}
            </span>
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {canReject(viewedCandidate)&&
            <button type="button" className="btn-outline-red" onClick={()=>handleUpdateApplicationStatus(viewedCandidate.id,"rejected")}>
              <XCircle size={15}/> Reject
            </button>}
          {canShortlist(viewedCandidate)&&
            <button type="button" className="btn-red" onClick={()=>handleUpdateApplicationStatus(viewedCandidate.id,"interview")}>
              Shortlist for Interview <ArrowRight size={15}/>
            </button>}
        </div>
      </div>
    </div>
  );
}

// A human correction is distinct from the original AI mark and always has an audit reason.
function MarkOverrideForm({ row, disabled, onSave, onClose }) {
  const [points, setPoints] = useState(String(row.awarded));
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const validReason = reason.trim().length >= 3 && reason.trim().length <= 500;
  const validPoints = points.trim() !== "" && Number.isInteger(Number(points)) &&
    Number(points) >= 0 && Number(points) <= row.maxPoints;
  const save = async (restore = false) => {
    if (saving || disabled || !validReason || (!restore && !validPoints)) return;
    setError("");
    setSaving(true);
    try {
      await onSave(restore ? null : Number(points), reason.trim());
      onClose();
    } catch (err) {
      setError(err.message || "Unable to save mark.");
      setSaving(false);
    }
  };
  const inputStyle = { display: "block", width: "100%", boxSizing: "border-box", padding: 6,
    borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} style={{ display: "grid", gap: 8, minWidth: 160 }}>
      <label>
        Corrected mark (0–{row.maxPoints})
        <input type="number" min={0} max={row.maxPoints} step={1} required
          value={points} disabled={saving || disabled}
          onChange={e => setPoints(e.target.value)} style={inputStyle} />
      </label>
      <label>
        Reason for correction
        <textarea required minLength={3} maxLength={500} rows={3} value={reason}
          disabled={saving || disabled} onChange={e => setReason(e.target.value)} style={inputStyle} />
      </label>
      {error && <span role="alert" style={{ color: "#b91c1c" }}>{error}</span>}
      <button className="btn-red" type="submit" disabled={saving || disabled || !validReason || !validPoints}>
        {saving ? "Saving..." : "Save mark"}
      </button>
      {row.hrOverride != null && (
        <button className="view-role-btn" type="button" disabled={saving || disabled || !validReason}
          onClick={() => save(true)}>Restore AI mark</button>
      )}
      <button className="view-role-btn" type="button" disabled={saving} onClick={onClose}>Cancel</button>
    </form>
  );
}
