// ==========================================
// 1. ACCOUNTS now live in PostgreSQL (backend/src/db/seedData.js).
// Passwords are checked by the backend with bcrypt; nothing secret is shipped to the browser.
// ==========================================

// ==========================================
// 2. TOP NAVBAR LINKS PER ROLE (NO LEFT SIDEBAR)
// When a user logs in, the top bar changes to show only their role's functions
// ==========================================
export const ROLE_MENUS = {
  guest: [
    { label: "Home", key: "home" },
    { label: "Jobs", key: "jobs" },
    { label: "Track Application", key: "track-application" },
    { label: "About", key: "about" },
    { label: "Contact", key: "contact" },
  ],
  hr: [
    { label: "Dashboard", key: "hr-dashboard" },
    { label: "Manage Jobs", key: "hr-jobs" },
    { label: "Rubric Builder", key: "hr-rubric" },
    { label: "CV Screening", key: "hr-screening" },
    { label: "Candidates", key: "hr-candidates" },
    { label: "Pipeline", key: "hr-pipeline" },
  ],
  interviewer: [
    { label: "Interviews", key: "int-interviews" },
    { label: "AI Questions", key: "int-questions" },
    { label: "Assessment", key: "int-assessment" },
    { label: "Interview Review", key: "int-review" },
  ],
  hiring_manager: [{ label: "Final Decisions", key: "manager-feedback" }],
  management: [{ label: "Dashboard", key: "management-dashboard" }],
  admin: [{ label: "Dashboard", key: "management-dashboard" }],
  candidate: [
    { label: "Home", key: "home" },
    { label: "Jobs", key: "jobs" },
    { label: "My Applications", key: "cand-applications" },
  ],
};

// ==========================================
// 4. SAMPLE ASSIGNED INTERVIEWS FOR INTERVIEWER (dasun.p)
// ==========================================
export const ASSIGNED_INTERVIEWS = [
  {
    id: "INT-101",
    candidateCode: "CAND-2026-014 (Anonymised)",
    candidateEmailNotice: "Interview invite sent via talentra-notify@surge.example.com",
    jobId: "software-engineer",
    jobTitle: "Software Engineer",
    interviewerUsername: "dasun.p",
    scheduledAt: "Dec 10, 2026 • 10:00 AM",
    aiSummary:
      "Strong full-stack project experience and clean REST API work; verify edge-case testing and scalability trade-offs.",
  },
  {
    id: "INT-102",
    candidateCode: "CAND-2026-019 (Anonymised)",
    candidateEmailNotice: "Interview invite sent via talentra-notify@surge.example.com",
    jobId: "cybersecurity-analyst",
    jobTitle: "Cybersecurity Analyst",
    interviewerUsername: "dasun.p",
    scheduledAt: "Dec 11, 2026 • 02:30 PM",
    aiSummary:
      "Solid Linux administration and log analysis skills; verify hands-on incident response workflow.",
  },
];
