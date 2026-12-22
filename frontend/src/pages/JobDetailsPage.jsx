import React, { useState } from "react";
import { ArrowLeft, MapPin, Briefcase, UploadCloud, CheckCircle2 } from "lucide-react";
import { JOBS_LIST } from "../data/jobsData";

export default function JobDetailsPage({
  jobId,
  jobs = [],
  currentUser = null,
  onApplyWithCv = () => {},
  onBackToJobs = () => {},
  onTrack = () => {},
}) {
  const [email, setEmail] = useState("");
  const [fullName,setFullName]=useState("");
  const [trackingCode,setTrackingCode]=useState("");
  const [cvFile, setCvFile] = useState(null);
  const [cvHighlights, setCvHighlights] = useState("");
  const [generatedCandidateId, setGeneratedCandidateId] = useState("");
  const [applyError, setApplyError] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const liveJob = Array.isArray(jobs) ? jobs.find((j) => j.id === jobId) : null;
  const fallbackJob = (JOBS_LIST || []).find((j) => j.id === jobId);
  const job = liveJob || fallbackJob;

  if (!job) {
    return (
      <section className="section-block">
        <div className="container">
          <p className="step-desc">Role not found.</p>
          <button type="button" className="btn-red" onClick={onBackToJobs}>
            Back to Jobs
          </button>
        </div>
      </section>
    );
  }

  // Uploads the PDF to the backend. The server validates it, extracts the text and
  // replies with the anonymised Candidate ID (or an error message we show to the user).
  const handleCvSubmit = async (e) => {
    e.preventDefault();
    if (!cvFile || !email.trim()) return;
    setApplyError("");
    setIsUploading(true);
    const result = await onApplyWithCv({ jobId: job.id, cvFile, cvText: cvHighlights.trim(), email: email.trim(), fullName: fullName.trim() });
    setIsUploading(false);

    if (result?.candidateCode) {
      setGeneratedCandidateId(result.candidateCode);
      setTrackingCode(result.trackingCode);
      setCvFile(null);
      setCvHighlights("");
    } else {
      setApplyError(result?.error || "Upload failed. Please try again.");
    }
  };

  return (
    <section className="section-block">
      <div className="container" style={{ maxWidth: 820 }}>
        <button
          type="button"
          className="view-role-btn"
          onClick={onBackToJobs}
          style={{ marginBottom: 16 }}
        >
          <ArrowLeft size={15} />
          <span>Back to all jobs</span>
        </button>

        <div className="job-card" style={{ padding: 28 }}>
          <h1 className="section-title" style={{ fontSize: 28, marginBottom: 6 }}>
            {job.title}
          </h1>

          <div className="job-meta" style={{ marginBottom: 16 }}>
            <span>{job.department}</span>
            <span>
              <MapPin size={14} color="#64748b" />
              {job.location}
            </span>
            <span>
              <Briefcase size={14} color="#64748b" />
              {job.type}
            </span>
          </div>

          <p className="step-desc" style={{ fontSize: 15, marginBottom: 24 }}>
            {job.description || job.summary}
          </p>

          {/* Blind CV Upload Form — issues an anonymised Candidate ID */}
          <div
            style={{
              padding: 20,
              borderRadius: 12,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
            }}
          >
            <h2 className="job-title" style={{ fontSize: 18, marginBottom: 4 }}>
              Apply with Blind CV Upload
            </h2>
            <p className="step-desc" style={{ marginBottom: 14 }}>
              Talentra assigns a unique <strong>Candidate ID</strong> and uses AI to find job-related evidence in your CV. A recruiter reviews the findings; AI does not make hiring decisions. Anonymisation reduces, but cannot eliminate, bias.
            </p>

            <form onSubmit={handleCvSubmit} style={{ display: "grid", gap: 12 }}>
              <label>Email address (required)
                <input required type="email" maxLength={160} value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" style={{width:"100%",padding:10,border:"1px solid #cbd5e1",borderRadius:8,marginTop:5}}/>
              </label>
              <label>Full name (optional, helps remove your name from screening)
                <input maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" style={{width:"100%",padding:10,border:"1px solid #cbd5e1",borderRadius:8,marginTop:5}}/>
              </label>
              <p className="step-desc">No account required. We'll provide a private tracking code after submission; contact details stay out of the initial staff and AI screening views.</p>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 8,
                  border: "1px dashed #d90429",
                  background: "#fff3f5",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <UploadCloud size={18} color="#d90429" />
                  {cvFile ? `Selected CV: ${cvFile.name}` : "Choose CV file (PDF, max 5 MB)"}
                </span>
                <span className="btn-red" style={{ padding: "6px 12px", fontSize: 12 }}>
                  Browse CV
                </span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  hidden
                  onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                />
              </label>

              <textarea
                rows={3}
                value={cvHighlights}
                onChange={(e) => setCvHighlights(e.target.value)}
                placeholder="Paste key skills, tools, or project highlights from your CV (helps AI match against the role rubric)..."
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                }}
              />

              <div>
                <button type="submit" className="btn-red" disabled={!cvFile || !email.trim() || isUploading}>
                  {isUploading ? "Uploading..." : <>Submit CV &amp; Get Candidate ID</>}
                </button>
              </div>
              {applyError && (
                <p role="alert" style={{ color: "#d90429", fontSize: 13, fontWeight: 600, margin: 0 }}>
                  {applyError}
                </p>
              )}
            </form>

            {generatedCandidateId && (
              <div
                style={{
                  marginTop: 16,
                  padding: 14,
                  borderRadius: 10,
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  color: "#065f46",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 14,
                }}
              >
                <CheckCircle2 size={20} />
                <div>
                  <strong>Application Submitted!</strong> Your anonymised Candidate ID is{" "}
                  <span
                    style={{
                      background: "#065f46",
                      color: "#ffffff",
                      padding: "2px 8px",
                      borderRadius: 6,
                      fontWeight: 800,
                    }}
                  >
                    {generatedCandidateId}
                  </span>
                  <p>Private tracking code: <strong style={{overflowWrap:"anywhere",fontFamily:"monospace"}}>{trackingCode}</strong></p>
                  <p>Keep both values somewhere safe. You will need them to check your application. The private code is shown only once.</p>
                  <button type="button" className="view-role-btn" onClick={()=>{const blob=new Blob([`Candidate ID: ${generatedCandidateId}\nPrivate tracking code: ${trackingCode}\nKeep these details private.\n`],{type:"text/plain"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`Talentra-${generatedCandidateId}-receipt.txt`;a.click();URL.revokeObjectURL(url);}}>Save receipt</button>
                  <button type="button" className="view-role-btn" onClick={onTrack}>Track application</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}