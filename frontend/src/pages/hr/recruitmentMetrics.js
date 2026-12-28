// A completed screening is a workflow milestone, not an automated hiring decision.
export function screeningStage(application) {
  return application.status === "applied" &&
    Number.isFinite(application.aiScore) && application.aiMaxScore > 0
    ? "screened" : application.status;
}

export function extractedSkills(application) {
  const skills = Array.isArray(application?.aiSkills) ? application.aiSkills : [];
  const seen = new Set();
  return skills.filter(skill => {
    if (typeof skill !== "string" || !skill.trim()) return false;
    const key = skill.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(skill => skill.trim());
}

export function countHiredThisMonth(applications, now = new Date()) {
  return applications.filter(app => {
    if (app.status !== "hired" || !app.hiredAt) return false;
    const hired = new Date(app.hiredAt);
    return hired.getFullYear() === now.getFullYear() &&
      hired.getMonth() === now.getMonth();
  }).length;
}
