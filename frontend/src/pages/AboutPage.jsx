import React from "react";
import { ShieldCheck, Users, FileCheck2 } from "lucide-react";

export default function AboutPage({ onNavigate }) {
  return (
    <section className="section-block">
      <div className="container">
        <h1 className="section-title" style={{ fontSize: 32, marginBottom: 10 }}>
          About Surge | Talentra
        </h1>
        <p className="hero-subtitle">
          Talentra is Surge&apos;s AI-assisted hiring copilot built to make
          recruitment faster, clearer, and fairer—while keeping humans in charge
          of hiring decisions.
        </p>

        <div className="jobs-grid" style={{ marginBottom: 28 }}>
          <div className="job-card">
            <ShieldCheck size={22} color="#d90429" style={{ marginBottom: 10 }} />
            <h2 className="job-title" style={{ marginBottom: 6 }}>
              Fair &amp; Anonymised Screening
            </h2>
            <p className="step-desc">
              Personal details are stripped before initial screening so reviews
              focus on role skills, qualifications, and evidence.
            </p>
          </div>

          <div className="job-card">
            <FileCheck2 size={22} color="#d90429" style={{ marginBottom: 10 }} />
            <h2 className="job-title" style={{ marginBottom: 6 }}>
              Rubric-Based Matching
            </h2>
            <p className="step-desc">
              Candidates are evaluated against a structured rubric with clear
              evidence—AI never rejects candidates on its own.
            </p>
          </div>

          <div className="job-card">
            <Users size={22} color="#d90429" style={{ marginBottom: 10 }} />
            <h2 className="job-title" style={{ marginBottom: 6 }}>
              Structured Interviews
            </h2>
            <p className="step-desc">
              Interviewers use tailored questions and shared scorecards so every
              candidate gets a consistent experience.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn-red"
          onClick={() => onNavigate("jobs")}
        >
          Explore Open Roles
        </button>
      </div>
    </section>
  );
}