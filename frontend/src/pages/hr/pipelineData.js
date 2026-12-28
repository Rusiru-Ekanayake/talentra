import { screeningStage } from "./recruitmentMetrics.js";

export const STAGES = [
  { label: "Applied", values: ["applied"], color: "#64748b" },
  { label: "Screened", values: ["screened"], color: "#2563eb" },
  { label: "Shortlisted / Interview", values: ["shortlisted", "interview"], color: "#d97706" },
  { label: "Awaiting Final Decision", values: ["decision_pending"], color: "#7c3aed" },
  { label: "Offer", values: ["offer"], color: "#0891b2" },
  { label: "Hired", values: ["hired"], color: "#16a34a" },
  { label: "Rejected", values: ["rejected"], color: "#dc2626" },
];
export const REVIEW_LABELS = { pending_review: "Pending Review", cleared: "Cleared", confirmed_concern: "Confirmed Concern" };
export const stageLabel = app => STAGES.find(s => s.values.includes(screeningStage(app)))?.label || app.status;
export const flagStatuses = app => (app.securityFlags || []).map(f => f.status);
export const hasScreening = app => Number.isFinite(app.aiScore) && Number.isFinite(app.aiMaxScore) && app.aiMaxScore > 0;
export const hasBlockingSecurity = app => flagStatuses(app).some(s => s !== "cleared");
export const canShortlist = app => screeningStage(app) === "screened" && hasScreening(app) && !app.hasInterview && !hasBlockingSecurity(app);
export const canReject = app => screeningStage(app) === "screened" && hasScreening(app) && !app.hasInterview && !flagStatuses(app).includes("pending_review");
export const missingAssignment = app => ["shortlisted", "interview"].includes(app.status) && !app.hasInterview;
export const canAssignMissing = app => missingAssignment(app) && hasScreening(app) && !hasBlockingSecurity(app);
export const jobFor = (app, jobs) => ({
  title: app.jobTitle || jobs.find(j => j.id === app.jobId)?.title || app.jobId,
  department: app.department || jobs.find(j => j.id === app.jobId)?.department || "",
});
export const scorePercent = app => hasScreening(app) ? Math.round(app.aiScore / app.aiMaxScore * 100) : null;
export function filterApplications(apps, jobs, filters) {
  return apps.filter(app => {
    const flags = flagStatuses(app);
    return (!filters.search.trim() || app.candidateCode?.toLowerCase().includes(filters.search.trim().toLowerCase())) &&
      (!filters.vacancy || app.jobId === filters.vacancy) &&
      (!filters.department || jobFor(app, jobs).department === filters.department) &&
      (!filters.security || (filters.security === "any" ? flags.length > 0 : filters.security === "none" ? flags.length === 0 : flags.includes(filters.security)));
  });
}
export function pipelineSummary(apps) {
  return {
    total: apps.length,
    interview: apps.filter(a => ["shortlisted", "interview"].includes(a.status)).length,
    hired: apps.filter(a => a.status === "hired").length,
    flags: apps.reduce((sum, a) => sum + (a.securityFlags || []).length, 0),
  };
}
export const interviewProgress = app => app.scorecardSubmitted || app.interviewStatus === "completed" ? "Interview completed" : app.questionsApproved ? "Questions prepared" : app.hasInterview ? "Interview assigned" : "Assignment missing";
