import React, { useState } from "react";
import {
  Sparkles,
  ArrowRight,
  Play,
  ShieldCheck,
  Zap,
  Lock,
  Code2,
  BarChart3,
  Shield,
  MapPin,
  Briefcase,
  Search,
  FileText,
  CheckCircle2,
  User,
} from "lucide-react";
import BrandLogo from "../components/BrandLogo";

// Fallback featured job cards used if no live jobs array is passed
const FEATURED_JOBS = [
  {
    id: "software-engineer",
    title: "Software Engineer",
    department: "Technology",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    description:
      "Build and maintain scalable web applications, APIs, and frontend/backend services.",
    Icon: Code2,
  },
  {
    id: "data-analyst",
    title: "Data Analyst",
    department: "Data & Analytics",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    description:
      "Clean datasets, write SQL queries, and create clear analytics reports and dashboards.",
    Icon: BarChart3,
  },
  {
    id: "cybersecurity-analyst",
    title: "Cybersecurity Analyst",
    department: "Cybersecurity",
    location: "Colombo, Sri Lanka",
    type: "Full-time",
    description:
      "Monitor security alerts, assess vulnerabilities, and support incident response.",
    Icon: Shield,
  },
];

const FALLBACK_ICONS = [Code2, BarChart3, Shield];

// Hero banner image on the right side of the top section
const HERO_TEAM_PHOTO =
  "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80";

// hideHeader lets App.jsx render a single shared navbar and footer across pages
// jobs lets HR additions, edits, and deletions reflect immediately on the Home page
export default function HomePage({
  onNavigate = () => {},
  hideHeader = false,
  jobs = [],
}) {
  // Tracks which top/footer navigation tab is currently highlighted
  const [activeNav, setActiveNav] = useState("Home");

  // Updates the active tab and tells the parent component which route to open
  const handleNavClick = (label) => {
    setActiveNav(label);
    onNavigate(label.toLowerCase());
  };

  // Prefer live jobs managed by HR; fall back to FEATURED_JOBS if empty
  const displayJobs =
    Array.isArray(jobs) && jobs.length > 0 ? jobs.slice(0, 3) : FEATURED_JOBS;

  return (
    <div className="page-wrap">
      {/* Render HomePage's own header only when used standalone */}
      {!hideHeader && (
        <header className="topbar">
          <div className="container topbar-inner">
            <button
              type="button"
              onClick={() => handleNavClick("Home")}
              style={{ background: "none", border: "none", cursor: "pointer" }}
            >
              <BrandLogo />
            </button>

            <nav className="nav-links" aria-label="Main navigation">
              {["Home", "Jobs", "About", "Contact"].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`nav-link ${activeNav === item ? "active" : ""}`}
                  onClick={() => handleNavClick(item)}
                >
                  {item}
                </button>
              ))}
            </nav>

            <div className="nav-actions">
              <button
                type="button"
                className="signin-btn"
                onClick={() => onNavigate("signin")}
              >
                <User size={16} />
                <span>Sign in</span>
              </button>

              <button
                type="button"
                className="btn-red"
                onClick={() => onNavigate("jobs")}
              >
                <span>Find a Job</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Hero section: value proposition on the left, team photo on the right */}
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-content">
            <div className="hero-pill">
              <Sparkles size={13} />
              <span>Smarter Hiring. Brighter Future.</span>
            </div>

            <h1 className="hero-title">
              Find work that
              <br />
              <span>moves you forward.</span>
            </h1>

            <p className="hero-subtitle">
              Discover exciting opportunities with Surge and experience a fair,
              transparent application process powered by AI.
            </p>

            <div className="hero-buttons">
              <button
                type="button"
                className="btn-red"
                onClick={() => onNavigate("jobs")}
              >
                <span>Explore Open Roles</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn-outline-red"
                onClick={() => onNavigate("about")}
              >
                <Play size={14} fill="currentColor" />
                <span>How it works</span>
              </button>
            </div>
          </div>

          <div className="hero-image-box">
            <img
              src={HERO_TEAM_PHOTO}
              alt="Team collaborating around a laptop"
            />
          </div>
        </div>
      </section>

      {/* Trust strip highlighting fair screening, updates, and data privacy */}
      <div className="container">
        <div className="trust-strip">
          <div className="trust-item">
            <ShieldCheck size={18} color="#d90429" />
            <span>Fair, consistent screening</span>
          </div>
          <div className="trust-item">
            <Zap size={18} color="#d90429" />
            <span>Clear application updates</span>
          </div>
          <div className="trust-item">
            <Lock size={18} color="#d90429" />
            <span>Your information handled responsibly</span>
          </div>
        </div>
      </div>

      {/* Featured / live job cards grid */}
      <section className="section-block">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Explore opportunities</h2>
            <button
              type="button"
              className="view-all-link"
              onClick={() => onNavigate("jobs")}
            >
              <span>View all jobs</span>
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="jobs-grid">
            {displayJobs.map((job, idx) => {
              const RoleIcon =
                job.Icon || FALLBACK_ICONS[idx % FALLBACK_ICONS.length];
              return (
                <article key={job.id} className="job-card">
                  <div className="job-card-top">
                    <div className="job-icon-box">
                      <RoleIcon size={20} />
                    </div>
                    <div>
                      <h3 className="job-title">{job.title}</h3>
                      <p className="job-dept">{job.department}</p>
                    </div>
                  </div>

                  {job.description && (
                    <p
                      style={{
                        fontSize: 13,
                        color: "#475569",
                        margin: "8px 0 10px",
                        lineHeight: 1.45,
                      }}
                    >
                      {job.description}
                    </p>
                  )}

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
                    onClick={() => onNavigate(`job/${job.id}`)}
                  >
                    <span>View role</span>
                    <ArrowRight size={14} />
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-step application process guide */}
      <div className="container">
        <div className="steps-strip">
          <h2 className="steps-heading">
            A clearer way
            <br />
            to apply
          </h2>

          <div className="step-box">
            <span className="step-num">1</span>
            <div>
              <Search size={18} color="#0f172a" style={{ marginBottom: 4 }} />
              <div className="step-title">Explore roles</div>
              <p className="step-desc">
                Browse available positions that match your skills.
              </p>
            </div>
          </div>

          <div className="step-box">
            <span className="step-num">2</span>
            <div>
              <FileText size={18} color="#0f172a" style={{ marginBottom: 4 }} />
              <div className="step-title">Submit your application</div>
              <p className="step-desc">
                Upload your CV and apply in just a few clicks.
              </p>
            </div>
          </div>

          <div className="step-box">
            <span className="step-num">3</span>
            <div>
              <CheckCircle2
                size={18}
                color="#0f172a"
                style={{ marginBottom: 4 }}
              />
              <div className="step-title">Track your progress</div>
              <p className="step-desc">
                Stay updated on your application status.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom call-to-action banner */}
      <div className="container">
        <div className="cta-banner">
          <div>
            <h2 className="cta-title">Ready for your next opportunity?</h2>
            <p className="cta-subtitle">
              Join Surge and be part of a team that builds what&apos;s next.
            </p>
          </div>

          <button
            type="button"
            className="btn-red"
            onClick={() => onNavigate("jobs")}
          >
            <span>Browse open roles</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Render HomePage's own footer only when used standalone */}
      {!hideHeader && (
        <footer className="footer">
          <div className="container footer-inner">
            <BrandLogo />

            <div className="footer-links">
              <button type="button" onClick={() => handleNavClick("Home")}>
                Home
              </button>
              <button type="button" onClick={() => handleNavClick("Jobs")}>
                Jobs
              </button>
              <button type="button" onClick={() => handleNavClick("About")}>
                About
              </button>
              <button type="button" onClick={() => handleNavClick("Contact")}>
                Contact
              </button>
              <button type="button" onClick={() => onNavigate("privacy")}>
                Privacy Policy
              </button>
              <button type="button" onClick={() => onNavigate("terms")}>
                Terms &amp; Conditions
              </button>
            </div>

            <div className="footer-right">
              <div className="social-icons" aria-label="Social links">
                <span>in</span>
                <span>▶</span>
                <span>𝕏</span>
              </div>
              <span>|</span>
              <span>© 2025 Surge Global. All rights reserved.</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}