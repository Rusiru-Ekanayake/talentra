import { Code2, BarChart3, Shield, Layers } from "lucide-react";

// Job roles shared across Home and Jobs pages
export const JOBS_LIST = [
  {
    id: "software-engineer",
    title: "Software Engineer",
    department: "Technology",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    Icon: Code2,
    summary:
      "Build reliable web applications and APIs alongside product and engineering teams.",
    mustHave: [
      "JavaScript / TypeScript and React or Node.js",
      "REST APIs and relational databases (PostgreSQL)",
      "Git workflows and clean testing habits",
    ],
    niceToHave: [
      "Docker or cloud deployment basics",
      "Experience with AI-assisted workflows",
    ],
  },
  {
    id: "data-analyst",
    title: "Data Analyst",
    department: "Data & Analytics",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    Icon: BarChart3,
    summary:
      "Turn recruitment and operational data into clear dashboards and actionable insights.",
    mustHave: [
      "SQL querying and data cleaning",
      "Excel / spreadsheets and BI dashboards",
      "Clear communication of metrics to stakeholders",
    ],
    niceToHave: [
      "Python (pandas) for data analysis",
      "Hiring funnel and time-to-hire reporting",
    ],
  },
  {
    id: "cybersecurity-analyst",
    title: "Cybersecurity Analyst",
    department: "Cybersecurity",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    Icon: Shield,
    summary:
      "Protect systems and candidate data, review security controls, and support incident response.",
    mustHave: [
      "Networking fundamentals and Linux basics",
      "Vulnerability assessment and security monitoring",
      "Understanding of data privacy and access controls",
    ],
    niceToHave: [
      "Security certifications (e.g., Security+)",
      "Experience securing web apps or APIs",
    ],
  },
  {
    id: "product-designer",
    title: "Product Designer",
    department: "Design",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    Icon: Layers,
    summary:
      "Design clear, accessible workflows for job seekers, hiring teams, and interviewers.",
    mustHave: [
      "UI/UX wireframing and prototyping in Figma",
      "Design systems and responsive layouts",
      "User-centered thinking for complex workflows",
    ],
    niceToHave: [
      "Basic HTML/CSS familiarity",
      "Accessibility (WCAG) awareness",
    ],
  },
];