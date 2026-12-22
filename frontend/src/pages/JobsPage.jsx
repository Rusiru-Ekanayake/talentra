import React, { useState } from "react";
import { ArrowRight, MapPin, Briefcase, Search, Code2, BarChart3, Shield } from "lucide-react";
import { JOBS_LIST } from "../data/jobsData";

const FALLBACK_ICONS = [Code2, BarChart3, Shield];

export default function JobsPage({ jobs = [], onSelectJob = () => {} }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All");

  // Use live HR-managed jobs from App.jsx; fall back to JOBS_LIST if empty
  const sourceJobs =
    Array.isArray(jobs) && jobs.length > 0 ? jobs : JOBS_LIST || [];

  const departments = [
    "All",
    ...new Set(sourceJobs.map((j) => j.department).filter(Boolean)),
  ];

  // Filter jobs by search text and selected department
  const filteredJobs = sourceJobs.filter((job) => {
    const matchesDept = department === "All" || job.department === department;
    const text = `${job.title || ""} ${job.department || ""} ${job.location || ""} ${
      job.description || job.summary || ""
    }`.toLowerCase();
    const matchesQuery = text.includes(query.trim().toLowerCase());
    return matchesDept && matchesQuery;
  });

  return (
    <section className="section-block">
      <div className="container">
        <div className="section-header" style={{ flexWrap: "wrap", gap: 16 }}>
          <div>
            <h1 className="section-title">Open Roles</h1>
            <p className="hero-subtitle" style={{ marginBottom: 0 }}>
              Explore current openings at Surge and view full role requirements.
            </p>
          </div>
        </div>

        {/* Search and department filter bar */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 24,
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "1px solid var(--border-light)",
              borderRadius: 8,
              padding: "9px 14px",
              flex: "1 1 260px",
              background: "#fff",
            }}
          >
            <Search size={16} color="#64748b" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role or location..."
              style={{
                border: "none",
                outline: "none",
                width: "100%",
                fontSize: 14,
              }}
            />
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                className={department === dept ? "btn-red" : "btn-outline-red"}
                style={{ padding: "8px 14px", fontSize: 13 }}
                onClick={() => setDepartment(dept)}
              >
                {dept}
              </button>
            ))}
          </div>
        </div>

        <div className="jobs-grid">
          {filteredJobs.map((job, idx) => {
            const RoleIcon =
              job.Icon || FALLBACK_ICONS[idx % FALLBACK_ICONS.length];
            const jobText =
              job.description ||
              job.summary ||
              "Role details and evaluation criteria managed by HR.";

            return (
              <article key={job.id} className="job-card">
                <div className="job-card-top">
                  <div className="job-icon-box">
                    <RoleIcon size={20} />
                  </div>
                  <div>
                    <h2 className="job-title">{job.title}</h2>
                    <p className="job-dept">{job.department}</p>
                  </div>
                </div>

                <p className="step-desc" style={{ marginBottom: 14 }}>
                  {jobText}
                </p>

                <div className="job-meta">
                  <span>
                    <MapPin size={14} color="#64748b" />
                    {job.location}
                  </span>
                  <span>
                    <Briefcase size={14} color="#64748b" />
                    {job.type}
                  </span>
                </div>

                <button
                  type="button"
                  className="view-role-btn"
                  onClick={() => onSelectJob(job.id)}
                >
                  <span>View role</span>
                  <ArrowRight size={14} />
                </button>
              </article>
            );
          })}
        </div>

        {filteredJobs.length === 0 && (
          <p className="step-desc" style={{ marginTop: 16 }}>
            No roles match your current filter.
          </p>
        )}
      </div>
    </section>
  );
}