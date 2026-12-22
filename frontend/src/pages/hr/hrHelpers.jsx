// Small shared helpers used by several HR workspace tabs.
import React from "react";

// Small coloured label showing whether the AI's quote was found in the CV.
// Verified = quote exists in the CV, Needs Review = could not be matched (0 marks until HR checks),
// Not Found = no evidence for this criterion.
export const EVIDENCE_STYLES = {
  verified: { label: "Verified", color: "#166534", background: "#dcfce7" },
  needs_review: { label: "Needs Review", color: "#92400e", background: "#fef3c7" },
  not_found: { label: "Not Found", color: "#475569", background: "#e2e8f0" },
};
export function EvidenceBadge({ status }) {
  const style = EVIDENCE_STYLES[status];
  if (!style) return null;
  return (
    <span style={{ marginLeft: 8, padding: "1px 8px", borderRadius: 999, whiteSpace: "nowrap", display: "inline-block", fontSize: 11, fontWeight: 700, color: style.color, background: style.background }}>
      {style.label}
    </span>
  );
}

// Shows an ISO date from the server as a short local time, e.g. "18 Dec, 14:05"
export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "recently";

// Converts an application returned by the backend into the "screening result" shape
// that the AI CV Screening cards below already display.
export const toScreeningResult = (app, jobTitle) => ({
  applicationId: app.id,
  candidateCode: app.candidateCode,
  cvFileName: app.cvFileName,
  jobTitle,
  rubricVersion: app.aiRubricVersion,
  engine: app.aiEngine,
  score: app.aiScore,
  maxScore: app.aiMaxScore,
  summary: app.aiSummary,
  breakdown: app.aiBreakdown || [],
  flags: app.aiFlags || [],
  anonymisedCvText: app.anonymisedCvText,
  anonymisedBy: app.anonymisedBy,
});
