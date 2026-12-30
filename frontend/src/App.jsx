import React, { useState, useEffect } from "react";
import { User, ArrowRight, LogOut, Menu, X } from "lucide-react";
import BrandLogo from "./components/BrandLogo";
import HomePage from "./pages/HomePage";
import JobsPage from "./pages/JobsPage";
import JobDetailsPage from "./pages/JobDetailsPage";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import SignInPage from "./pages/SignInPage";
import TrackApplicationPage from "./pages/TrackApplicationPage";
import HrWorkspacePage from "./pages/HrWorkspacePage";
import InterviewerWorkspacePage from "./pages/InterviewerWorkspacePage";
import InterviewAdminPage from "./pages/InterviewAdminPage";
import { ROLE_MENUS } from "./data/rbacData";
import { api, getToken, setToken } from "./services/api";

// =============================================================================
// APP SHELL: holds the signed-in user and the shared data (jobs, rubrics,
// applications). All data now comes from the Express + PostgreSQL backend
// through src/services/api.js (localStorage is no longer the source of truth).
// =============================================================================
export default function App() {
  // null means logged out (guest); otherwise holds { username, fullName, role, roleLabel, initials }
  const [currentUser, setCurrentUser] = useState(null);
  const [route, setRoute] = useState("home");
  const [selectedJobId, setSelectedJobId] = useState("software-engineer");
  const [isMenuOpen, setIsMenuOpen] = useState(false); // mobile hamburger menu

  // Shared data loaded from the API
  const [rubrics, setRubrics] = useState({});
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);

  // Public job list: anyone (even guests) can see open vacancies
  useEffect(() => {
    api.listJobs().then(setJobs).catch((err) => console.error("Could not load jobs:", err));
  }, []);

  // Restore the session after a page refresh if a token is still saved in this tab
  useEffect(() => {
    if (!getToken()) return;
    api.me()
      .then(({ user }) => handleLogin(user))
      .catch(() => setToken(null));
  }, []);

  // Whenever the signed-in user changes, load the data THEIR role is allowed to see.
  // The backend decides what comes back (e.g. a candidate only gets their own applications).
  useEffect(() => {
    if (!currentUser) {
      setRubrics({});
      setApplications([]);
      return;
    }
    api.listApplications().then(setApplications).catch((err) => console.error(err));
    if (currentUser.role !== "candidate") {
      api.listRubrics().then(setRubrics).catch((err) => console.error(err));
    }
  }, [currentUser]);

  // Candidate submits a CV: uploads the PDF to the backend, which returns the anonymised Candidate ID.
  // Returns { candidateCode } on success or { error } so the page can show the right message.
  const handleApplyWithCv = async ({ jobId, cvFile, cvText, email, fullName }) => {
    try {
      return await api.applyAsGuest(jobId, cvFile, cvText, email, fullName);
    } catch (err) {
      return { error: err.message };
    }
  };

  // Pick top navigation links dynamically based on the logged-in user's role
  const activeRole = currentUser ? currentUser.role : "guest";
  const navItems = ROLE_MENUS[activeRole] || ROLE_MENUS.guest;

  const handleNavigate = (target) => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setIsMenuOpen(false); // close the mobile menu after choosing a page
    if (target === "cand-applications" && currentUser?.role === "candidate") {
      api.listApplications().then(setApplications).catch(console.error);
    }
    if (target.startsWith("job/")) {
      setSelectedJobId(target.replace("job/", ""));
      setRoute("job-details");
      return;
    }
    setRoute(target);
  };

  // Called when SignInPage succeeds (the token is already saved by SignInPage)
  const handleLogin = (userRecord) => {
    setCurrentUser(userRecord);
    if (userRecord.role === "hr") {
      setRoute("hr-dashboard");
    } else if (userRecord.role === "interviewer") {
      setRoute("int-interviews");
    } else if(userRecord.role === "hiring_manager"){
      setRoute("manager-feedback");
    } else if(["management","admin"].includes(userRecord.role)){
      setRoute("management-dashboard");
    } else {
      setRoute("home");
    }
  };

  // Sign out back to public Home page
  const handleLogout = () => {
    setToken(null); // forget the login token
    setCurrentUser(null);
    setRoute("home");
  };

  return (
    <div className="page-wrap">
      {/* Top Navigation Bar (updates dynamically for HR / Interviewer / Candidate / Guest) */}
      <header className="topbar">
        <div className="container topbar-inner">
          <button
            type="button"
            onClick={() => handleNavigate(currentUser ? navItems[0].key : "home")}
            style={{ background: "none", border: "none", cursor: "pointer" }}
          >
            <BrandLogo />
          </button>

          {/* Hamburger button: only visible on phones/tablets (see .menu-toggle in home.css) */}
          <button
            type="button"
            className="menu-toggle"
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <nav className={`nav-links ${isMenuOpen ? "open" : ""}`} aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive =
                route === item.key || (item.key === "jobs" && route === "job-details");
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-link ${isActive ? "active" : ""}`}
                  onClick={() => handleNavigate(item.key)}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="nav-actions">
            {!currentUser ? (
              <>
                <button type="button" className="signin-btn" onClick={() => handleNavigate("signin")}>
                  <User size={16} />
                  <span>Staff sign in</span>
                </button>
                <button type="button" className="btn-red find-job-btn" onClick={() => handleNavigate("jobs")}>
                  <span>Find a Job</span>
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: "50%",
                      background: "#d90429",
                      color: "#ffffff",
                      fontWeight: 700,
                      fontSize: 13,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {currentUser.initials}
                  </div>
                  <div className="user-meta" style={{ lineHeight: 1.2 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{currentUser.fullName}</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>
                      {currentUser.username} • {currentUser.roleLabel}
                    </div>
                  </div>
                </div>

                <button type="button" className="signin-btn" onClick={handleLogout}>
                  <LogOut size={15} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={{ flex: 1 }}>
        {route === "home" && <HomePage onNavigate={handleNavigate} hideHeader jobs={jobs} />}
        {route === "jobs" && (
          <JobsPage
            jobs={jobs}
            onSelectJob={(id) => {
              setSelectedJobId(id);
              setRoute("job-details");
            }}
          />
        )}
        {route === "job-details" && (
          <JobDetailsPage
            jobId={selectedJobId}
            jobs={jobs}
            currentUser={currentUser}
            onApplyWithCv={handleApplyWithCv}
            onBackToJobs={() => handleNavigate("jobs")}
            onTrack={() => handleNavigate("track-application")}
          />
        )}
        {route === "track-application" && <TrackApplicationPage/>}
        {route === "about" && <AboutPage onNavigate={handleNavigate} />}
        {route === "contact" && <ContactPage />}
        {route === "privacy" && (
          <section className="section-block">
            <div className="container">
              <h1 className="section-title" style={{ fontSize: 28 }}>Privacy Policy</h1>
              <p className="step-desc">
                Candidate data is handled responsibly and evaluated fairly against role-specific rubrics.
              </p>
            </div>
          </section>
        )}
        {route === "terms" && (
          <section className="section-block">
            <div className="container">
              <h1 className="section-title" style={{ fontSize: 28 }}>Terms &amp; Conditions</h1>
              <p className="step-desc">
                Standard terms governing use of the Surge Global recruitment and evaluation portal.
              </p>
            </div>
          </section>
        )}
        {route === "cand-applications" && (
          <section className="section-block">
            <div className="container" style={{ maxWidth: 780 }}>
              <h1 className="section-title" style={{ fontSize: 28, marginBottom: 6 }}>
                My Applications
              </h1>
              <p className="step-desc" style={{ marginBottom: 18 }}>
                Signed in as {currentUser?.fullName} ({currentUser?.username}). Track your status by Candidate ID.
              </p>
              <div style={{ display: "grid", gap: 12 }}>
                {applications
                  .filter(
                    (app) =>
                      // the backend already returns only this candidate's applications
                      app.candidateUsername === currentUser?.username
                  )
                  .map((app) => {
                    const jobObj = jobs.find((j) => j.id === app.jobId);
                    return (
                      <div key={app.id} className="job-card" style={{ padding: 16 }}>
                        <div style={{ fontWeight: 800, color: "#d90429", fontSize: 13 }}>
                          Candidate ID: {app.candidateCode}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 16 }}>
                          {jobObj ? jobObj.title : app.jobId}
                        </div>
                        <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                          CV: {app.cvFileName || "Uploaded CV"} • Status:{" "}
                          <strong style={{ textTransform: "capitalize" }}>{app.status}</strong> • Applied:{" "}
                          {app.appliedDate}
                        </div>
                        {(app.updates || []).map((update, index) => <p key={index} className="step-desc" style={{ marginTop: 8 }}>{update.message}</p>)}
                      </div>
                    );
                  })}
              </div>
            </div>
          </section>
        )}
        {route === "signin" && <SignInPage onLogin={handleLogin} onNavigate={handleNavigate} />}

        {/* Protected HR Workspace */}
        {currentUser?.role === "hr" && route.startsWith("hr-") && (
          <HrWorkspacePage
            currentUser={currentUser}
            activeTab={route}
            setActiveTab={setRoute}
            rubrics={rubrics}
            setRubrics={setRubrics}
            jobs={jobs}
            setJobs={setJobs}
            applications={applications}
            setApplications={setApplications}
          />
        )}

        {currentUser?.role === "hiring_manager" && route === "manager-feedback" && <InterviewAdminPage/>}
        {["management","admin"].includes(currentUser?.role) && route === "management-dashboard" && <section className="section-block"><div className="container">
          <h1 className="section-title">Recruitment Overview</h1>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
          {[["Open vacancies",jobs.length],["Applications",applications.length],["Shortlisted",applications.filter(a=>["shortlisted","interview","decision_pending"].includes(a.status)).length],["Hired",applications.filter(a=>a.status==="hired").length]].map(([label,count])=><div className="job-card" key={label} style={{padding:20}}><h2 className="job-title">{label}</h2><strong style={{fontSize:28}}>{count}</strong></div>)}
          </div></div></section>}
        {/* Protected Interviewer Workspace */}
        {currentUser?.role === "interviewer" && route.startsWith("int-") && (
          <InterviewerWorkspacePage
            currentUser={currentUser}
            activeTab={route}
            setActiveTab={handleNavigate}
            rubrics={rubrics}
          />
        )}
      </main>

      {/* Shared Footer */}
      <footer className="footer">
        <div className="container footer-inner">
          <BrandLogo />

          <div className="footer-links">
            <button type="button" onClick={() => handleNavigate("home")}>
              Home
            </button>
            <button type="button" onClick={() => handleNavigate("jobs")}>
              Jobs
            </button>
            <button type="button" onClick={() => handleNavigate("about")}>
              About
            </button>
            <button type="button" onClick={() => handleNavigate("contact")}>
              Contact
            </button>
            <button type="button" onClick={() => handleNavigate("privacy")}>
              Privacy Policy
            </button>
            <button type="button" onClick={() => handleNavigate("terms")}>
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
            <span>© 2026 Surge Global. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}