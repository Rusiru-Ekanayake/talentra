// ============================================================================
// API CLIENT: the ONLY place the React app talks to the Express backend.
// Every page calls these functions instead of using fetch() directly, so the
// backend address, the login token and error handling live in one file.
// ============================================================================

// In Docker, nginx forwards /api to Express. In local dev, vite.config.js does the same.
const BASE = "/api";
const TOKEN_KEY = "talentra_token";

// The JWT token is kept for this browser tab only (cleared when the tab closes)
export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

async function request(path, { method = "GET", body, formData } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Turn the backend's { error: "..." } into a normal JavaScript error the page can show
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // ---- Auth ----
  login: (username, password) => request("/auth/login", { method: "POST", body: { username, password } }),
  me: () => request("/auth/me"),

  // ---- Jobs ----
  listJobs: () => request("/jobs"),
  createJob: (job) => request("/jobs", { method: "POST", body: job }),
  updateJob: (id, job) => request(`/jobs/${id}`, { method: "PUT", body: job }),
  closeJob: (id) => request(`/jobs/${id}`, { method: "DELETE" }),

  // ---- Rubrics ----
  listRubrics: () => request("/rubrics"),
  publishRubric: (jobId, criteria) => request(`/rubrics/${jobId}`, { method: "PUT", body: { criteria } }),
  unpublishRubric: (jobId) => request(`/rubrics/${jobId}/unpublish`, { method: "POST" }),

  // ---- Applications ----
  listApplications: () => request("/applications"),
  applyAsGuest: (jobId, cvFile, cvText, email, fullName) => {
    const fd=new FormData();
    fd.append("jobId",jobId);fd.append("cv",cvFile);fd.append("email",email);
    if(cvText)fd.append("cvText",cvText);
    if(fullName)fd.append("fullName",fullName);
    return request("/guest-applications",{method:"POST",formData:fd});
  },
  trackApplication: (candidateCode,trackingCode) => request("/guest-applications/track",{method:"POST",body:{candidateCode,trackingCode}}),
  apply: (jobId, cvFile, cvText) => {
    const fd = new FormData();
    fd.append("jobId", jobId);
    if (cvText) fd.append("cvText", cvText);
    fd.append("cv", cvFile);
    return request("/applications", { method: "POST", formData: fd });
  },
  updateStatus: (appId, status, reason = "") =>
    request(`/applications/${appId}/status`, { method: "PATCH", body: { status, reason } }),
  addNote: (appId, text) => request(`/applications/${appId}/notes`, { method: "POST", body: { text } }),

  listSecurityFlags: () => request("/security-flags"),
  reviewSecurityFlag: (id, outcome, expectedStatus, reason) => request(`/security-flags/${id}`, { method: "PATCH", body: { outcome, expectedStatus, reason } }),

  // ---- Interview preparation and feedback ----
  suggestSkills: (jobId) => request(`/interviews/jobs/${jobId}/skills`, { method: "POST" }),
  generateCandidateQuestions: (id) => request(`/interviews/${id}/questions/generate`,{method:"POST"}),
  approveCandidateQuestions: (id,body) => request(`/interviews/${id}/questions`,{method:"PUT",body}),
  listInterviews: () => request("/interviews"),
  saveAssessmentDraft: (id, body) => request(`/interviews/${id}/draft`,{method:"PUT",body}),
  markFeedbackRelevant: (id, body) => request(`/interviews/${id}/feedback-relevance/mark-relevant`,{method:"POST",body}),
  generateAssessmentSummary: (id, body) => request(`/interviews/${id}/assessment-summary`,{method:"POST",body}),
  submitScorecard: (id, body) => request(`/interviews/${id}/scorecard`, { method: "POST", body }),
  feedbackSummary: (id) => request(`/interviews/${id}/summary`, { method: "POST" }),
  // ---- AI screening ----
  screenOne: (appId) => request(`/applications/${appId}/screen`, { method: "POST" }),
  screenAll: (jobId) => request(`/jobs/${jobId}/screen-all`, { method: "POST" }),
  overrideMark: (appId, criterionId, points, reason) =>
    request(`/applications/${appId}/criteria/${criterionId}`, { method: "PATCH", body: { points, reason } }),
  aiStatus: () => request("/ai/status"),
};
