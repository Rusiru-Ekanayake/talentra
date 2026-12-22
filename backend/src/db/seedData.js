// Demo data loaded into an EMPTY database on first start (mirrors the frontend's rbacData.js).
// All demo accounts share the password below. It is hashed with bcrypt before saving.
export const DEMO_PASSWORD = "SurgeDemo@2026";

export const USERS = [
  { username: "ayesha.f",  fullName: "Ayesha Fernando",   role: "candidate" },
  { username: "dasun.p",   fullName: "Dasun Perera",      role: "interviewer" },
  { username: "pavani.j",  fullName: "Pavani Jayasuriya", role: "hr" },              // HR / Recruiter
  { username: "ricky.b",   fullName: "Ricky Balasooriya", role: "hiring_manager" },  // Hiring Manager
  { username: "kavindi.r", fullName: "Kavindi Rodrigo",   role: "management" },      // Senior Manager
];

export const JOBS = [
  { id: "software-engineer", title: "Software Engineer", department: "Technology", type: "Full-time",
    description: "Build and maintain scalable web applications, APIs, and frontend/backend services.", createdAt: "2026-11-15" },
  { id: "data-analyst", title: "Data Analyst", department: "Data & Analytics", type: "Full-time",
    description: "Clean datasets, write SQL queries, and create clear analytics reports and dashboards.", createdAt: "2026-11-20" },
  { id: "cybersecurity-analyst", title: "Cybersecurity Analyst", department: "Cybersecurity", type: "Full-time",
    description: "Monitor security alerts, assess vulnerabilities, and support incident response.", createdAt: "2026-11-25" },
  { id: "qa-intern", title: "QA Automation Intern", department: "Quality Assurance", type: "Internship",
    description: "Write automated test cases and verify software quality across releases.", createdAt: "2026-12-01" },
];

export const RUBRICS = {
  "software-engineer": [
    ["Core Programming & System Design", 40], ["Databases & APIs", 25],
    ["Testing, Security & Code Quality", 20], ["Collaboration & Problem Solving", 15]],
  "cybersecurity-analyst": [
    ["Network & Linux Security", 35], ["Vulnerability Assessment & Threat Response", 30],
    ["Compliance & Access Controls", 20], ["Incident Reporting", 15]],
  "data-analyst": [
    ["SQL & Data Cleaning", 40], ["Data Visualization & Dashboards", 25],
    ["Statistical & Analytical Thinking", 20], ["Stakeholder Communication", 15]],
};

// [number, candidate username, jobId, status, appliedDate, cvText]
export const APPLICATIONS = [
  [1, "ayesha.f", "software-engineer", "shortlisted", "2026-12-02", "4 years experience in core programming, system design, React, Node.js, REST APIs, PostgreSQL databases, automated unit testing, and agile collaboration."],
  [2, null, "software-engineer", "applied", "2026-12-03", "2 years building frontend web apps with JavaScript, basic SQL databases, and REST APIs. Eager to grow in system design and security testing."],
  [3, null, "software-engineer", "applied", "2026-12-04", "5 years backend engineering, distributed system design, microservices APIs, database indexing, security auditing, CI/CD testing, and problem solving."],
  [4, null, "cybersecurity-analyst", "hired", "2026-12-05", "Certified SOC analyst with network and Linux security administration, vulnerability assessment, SIEM threat response, and incident reporting."],
  [5, null, "cybersecurity-analyst", "applied", "2026-12-06", "Linux server hardening, penetration testing, vulnerability scanning, ISO 27001 compliance, access controls, and threat analysis."],
  [6, null, "cybersecurity-analyst", "applied", "2026-12-07", "Junior IT support transitioning to cybersecurity; familiar with basic network monitoring, access controls, and incident documentation."],
  [7, null, "data-analyst", "shortlisted", "2026-12-04", "3 years SQL querying, Python data cleaning, Power BI dashboards, statistical modeling, and stakeholder communication."],
  [8, null, "data-analyst", "applied", "2026-12-07", "Data visualization in Tableau, SQL reporting, Excel data cleaning, and business KPI presentations."],
];
