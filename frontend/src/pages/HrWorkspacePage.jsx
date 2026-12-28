import React, { useState, useEffect, useRef } from "react";
import { api } from "../services/api";
import { toScreeningResult } from "./hr/hrHelpers";
import { screeningStage, extractedSkills, countHiredThisMonth } from "./hr/recruitmentMetrics.js";
import { isStarterRubric, suggestedCriteria, skillCategory, rebalanceCriteria } from "./hr/jobSkillDraft.js";
import DashboardTab from "./hr/DashboardTab";
import CandidateProfileView from "./hr/CandidateProfileView";
import CandidatesTab from "./hr/CandidatesTab";
import RubricBuilderTab from "./hr/RubricBuilderTab";
import ScreeningTab from "./hr/ScreeningTab";
import ManageJobsTab from "./hr/ManageJobsTab";
import PipelineTab from "./hr/PipelineTab";


export default function HrWorkspacePage({
  currentUser,
  activeTab,
  setActiveTab,
  rubrics = {},
  setRubrics = () => {},
  jobs = [],
  setJobs = () => {},
  applications = [],
  setApplications = () => {},
}) {
  const safeJobs = Array.isArray(jobs) ? jobs : [];
  const safeApplications = Array.isArray(applications) ? applications : [];

  const jobOptions =
    safeJobs.length > 0
      ? safeJobs.map((j) => ({ id: j.id, title: j.title, department: j.department }))
      : Object.entries(rubrics).map(([id, r]) => ({
          id,
          title: r.jobTitle,
          department: r.department || "General",
        }));

  const [selectedJobId, setSelectedJobId] = useState(
    jobOptions[0]?.id || "software-engineer"
  );
  useEffect(() => {
    if (jobOptions.length && !jobOptions.some(job => job.id === selectedJobId)) {
      setSelectedJobId(jobOptions[0].id);
    }
  }, [jobOptions, selectedJobId]);
  const [newCriterionName, setNewCriterionName] = useState("");
  const [newCriterionPoints, setNewCriterionPoints] = useState(10);
  const [newCriterionCategory, setNewCriterionCategory] = useState("Must-have");
  const [editCriterionCategory, setEditCriterionCategory] = useState("Must-have");
  const [rubricDrafts, setRubricDrafts] = useState({});
  const [suggestingJobs, setSuggestingJobs] = useState({});
  const [suggestionNotices, setSuggestionNotices] = useState({});
  const attemptedSuggestions = useRef(new Set());
  const pendingSuggestions = useRef(new Set());
  const [rubricPublishedNotice, setRubricPublishedNotice] = useState("");
  const [selectedApplicantId, setSelectedApplicantId] = useState("");
  const [aiSummaryResult, setAiSummaryResult] = useState(null);
  const [batchAiResults, setBatchAiResults] = useState([]);
  const [isScanningAi, setIsScanningAi] = useState(false);
  const [rbacNotice, setRbacNotice] = useState("");

  // Candidate Profile Drawer/View State
  const [viewingCandidateId, setViewingCandidateId] = useState(null);
  const [profileSubTab, setProfileSubTab] = useState("summary"); // "summary" | "breakdown" | "journey"
  const [showAnonymisedCvModal, setShowAnonymisedCvModal] = useState(false);
  const [highlightedEvidence, setHighlightedEvidence] = useState("");
  const [candidateSearchQuery, setCandidateSearchQuery] = useState("");
  const [candidateStatusFilter, setCandidateStatusFilter] = useState("all");
  const [hrNoteDraft, setHrNoteDraft] = useState("");

  // Inline edit state for any criterion in the rubric
  const [editingCriterionId, setEditingCriterionId] = useState(null);
  const [editCriterionName, setEditCriterionName] = useState("");
  const [editCriterionPoints, setEditCriterionPoints] = useState(10);

  // HR Job Management State
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newJobDepartment, setNewJobDepartment] = useState("Technology");
  const [newJobLocation, setNewJobLocation] = useState("Colombo, Sri Lanka");
  const [newJobType, setNewJobType] = useState("Full-time");
  const [newJobDescription, setNewJobDescription] = useState("");

  const [editingJobId, setEditingJobId] = useState(null);
  const [editJobDraft, setEditJobDraft] = useState({
    title: "",
    department: "",
    location: "",
    type: "Full-time",
    description: "",
  });

  // =========================================================================
  // LIVE DASHBOARD METRICS
  // =========================================================================
  const totalVacanciesCount = safeJobs.length;
  const totalApplicantsCount = safeApplications.length;
  const shortlistedCount = safeApplications.filter(
    (app) => ["shortlisted","interview","decision_pending"].includes(app.status)
  ).length;
  const hiredThisMonthCount = countHiredThisMonth(safeApplications);

  // Swap one application in the list for the fresh copy the backend sent back
  const replaceApplication = (updated) =>
    setApplications((prevApps) => prevApps.map((app) => (app.id === updated.id ? updated : app)));

  // =========================================================================
  // ROLE-PROTECTED CANDIDATE STATUS ACTIONS (SHORTLIST, REJECT, MOVE TO INTERVIEW)
  // The backend re-checks the role and the allowed stage move, records the decision
  // in the audit log and sends the candidate an approved notification.
  // =========================================================================
  const handleUpdateApplicationStatus = async (applicationId, newStatus, reason = "") => {
    if (currentUser?.role !== "hr") {
      setRbacNotice("Access denied: Only HR can update candidate status.");
      return null;
    }
    if (newStatus === "rejected" && !reason.trim()) {
      reason = window.prompt("Enter a reason for rejection:")?.trim() || "";
      if (!reason) return null;
    }
    setRbacNotice("");
    try {
      const updated = await api.updateStatus(applicationId, newStatus, reason);
      replaceApplication(updated);
      setRbacNotice(newStatus === "interview" ? "Candidate assigned to the interviewer." : "Recruitment status updated.");
      return updated;
    } catch (err) {
      setRbacNotice(err.message); // e.g. 'Cannot move a candidate from "applied" to "hired"'
      return null;
    }
  };

  // Private HR note, saved in PostgreSQL (hr_notes table)
  const handleSaveHrNote = async (applicationId) => {
    if (!hrNoteDraft.trim()) return;
    try {
      replaceApplication(await api.addNote(applicationId, hrNoteDraft.trim()));
      setHrNoteDraft("");
    } catch (err) {
      setRbacNotice(err.message);
    }
  };

  const handleOpenCandidateProfile = (applicationId) => {
    setViewingCandidateId(applicationId);
    setProfileSubTab("summary");
    setShowAnonymisedCvModal(false);
    setHighlightedEvidence("");
    setHrNoteDraft("");
  };

  // =========================================================================
  // HR JOB CRUD HANDLERS
  // =========================================================================
  const ensureHrPermission = () => {
    if (currentUser?.role !== "hr") {
      setRbacNotice("Access denied: Only HR can manage job postings.");
      return false;
    }
    setRbacNotice("");
    return true;
  };

  // Create a vacancy and open its blank rubric for automatic AI suggestions.
  const handleCreateJob = async (e) => {
    e.preventDefault();
    if (!ensureHrPermission() || !newJobTitle.trim()) return;
    if (!newJobDescription.trim()) {
      setRbacNotice("Enter the job description so AI can extract the role's skills.");
      return;
    }
    try {
      const createdJob = await api.createJob({
        title: newJobTitle.trim(),
        department: newJobDepartment.trim() || "General",
        location: newJobLocation.trim() || "Colombo, Sri Lanka",
        type: newJobType,
        description: newJobDescription.trim(),
      });
      setJobs((prev) => [createdJob, ...prev]);
      setRubrics(prev => ({...prev, [createdJob.id]: {
        jobTitle: createdJob.title, department: createdJob.department,
        version: "v1.0", isPublishedToAi: false, criteria: [],
      }}));
      setNewJobTitle("");
      setNewJobDescription("");
      setSelectedJobId(createdJob.id);
      setRubricPublishedNotice("");
      setActiveTab("hr-rubric");
    } catch (err) {
      setRbacNotice(err.message);
    }
  };

  const handleStartEditJob = (job) => {
    if (!ensureHrPermission()) return;
    setEditingJobId(job.id);
    setEditJobDraft({
      title: job.title || "",
      department: job.department || "",
      location: job.location || "",
      type: job.type || "Full-time",
      description: job.description || "",
    });
  };

  const handleSaveEditJob = async (jobId) => {
    if (!ensureHrPermission() || !editJobDraft.title.trim()) return;
    try {
      const saved = await api.updateJob(jobId, {
        title: editJobDraft.title.trim(),
        department: editJobDraft.department.trim() || "General",
        location: editJobDraft.location.trim() || "Colombo, Sri Lanka",
        type: editJobDraft.type,
        description: editJobDraft.description,
      });
      setJobs((prev) => prev.map((job) => (job.id === jobId ? saved : job)));
      if (saved.description !== safeJobs.find(j => j.id === jobId)?.description) {
        attemptedSuggestions.current.delete(jobId);
        setSuggestionNotices(prev => ({...prev, [jobId]: "Description updated. Generate skills again to review the revised requirements."}));
      }
      setEditingJobId(null);
    } catch (err) {
      setRbacNotice(err.message);
    }
  };

  // "Delete" closes the vacancy on the server; its applications and history are kept.
  const handleDeleteJob = async (jobId) => {
    if (!ensureHrPermission()) return;
    try {
      await api.closeJob(jobId);
      setJobs((prev) => prev.filter((job) => job.id !== jobId));
      if (editingJobId === jobId) setEditingJobId(null);
    } catch (err) {
      setRbacNotice(err.message);
    }
  };

  // =========================================================================
  // JOB-SPECIFIC RUBRIC BUILDER HELPERS
  // =========================================================================
  const selectedJobObj = jobOptions.find((j) => j.id === selectedJobId);
  const activeRubric = rubrics[selectedJobId] || {
    jobTitle: selectedJobObj?.title || "Selected Role",
    department: selectedJobObj?.department || "General",
    version: "v1.0",
    isPublishedToAi: false,
    criteria: [],
  };

  const storedCriteria = isStarterRubric(activeRubric) ? [] : (activeRubric.criteria || []);
  const safeCriteria = rubricDrafts[selectedJobId] ?? storedCriteria;
  const publishedCriteria = activeRubric.isPublishedToAi ? storedCriteria : [];
  const totalPoints = safeCriteria.reduce((sum, item) => sum + Number(item.maxPoints || 0), 0);
  const publishedTotalPoints = publishedCriteria.reduce((sum, item) => sum + Number(item.maxPoints || 0), 0);
  const isSuggesting = !!suggestingJobs[selectedJobId];
  const selectedDescription = safeJobs.find(j => j.id === selectedJobId)?.description || "";
  const setDraft = criteria => setRubricDrafts(prev => ({...prev, [selectedJobId]: criteria}));

  const generateSkills = async jobId => {
    if (!jobId || pendingSuggestions.current.has(jobId)) return;
    pendingSuggestions.current.add(jobId);
    attemptedSuggestions.current.add(jobId);
    setSuggestingJobs(prev => ({...prev, [jobId]: true}));
    setSuggestionNotices(prev => ({...prev, [jobId]: "Reading the saved job description with Qwen. This may take a moment..."}));
    try {
      const result = await api.suggestSkills(jobId);
      const criteria = suggestedCriteria(result);
      if (!criteria.length) {
        setSuggestionNotices(prev => ({...prev, [jobId]: "No skills could be verified in this job description. Retry or add criteria manually."}));
        return;
      }
      setRubricDrafts(prev => ({...prev, [jobId]: criteria}));
      const note = criteria.length > 15 ? " Keep up to 15 criteria before publishing." : "";
      const omitted = result.omitted ? ` ${result.omitted} unsupported suggestion(s) omitted.` : "";
      const defaulted = result.defaultedWeights ? ` ${result.defaultedWeights} missing or invalid weight(s) were assigned default importance; review their marks.` : "";
      setSuggestionNotices(prev => ({...prev, [jobId]: `Extracted ${criteria.length} job-specific skills using ${result.engine}. Suggested weights are balanced to 100 marks. Review before publishing.${omitted}${defaulted}${note}`}));
    } catch (err) {
      setSuggestionNotices(prev => ({...prev, [jobId]: err.message + " The vacancy is saved; retry or add criteria manually."}));
    } finally {
      pendingSuggestions.current.delete(jobId);
      setSuggestingJobs(prev => ({...prev, [jobId]: false}));
    }
  };

  const handleSuggestSkills = () => {
    setRubricPublishedNotice("");
    setEditingCriterionId(null);
    generateSkills(selectedJobId);
  };

  // Automatically generate the initial draft only for an empty or legacy starter rubric.
  // Never replace an existing approved or manually edited rubric on navigation.
  useEffect(() => {
    if (activeTab !== "hr-rubric" || !selectedJobId || !rubrics[selectedJobId] ||
        !selectedDescription.trim() || activeRubric.isPublishedToAi || safeCriteria.length ||
        Object.hasOwn(rubricDrafts, selectedJobId) || attemptedSuggestions.current.has(selectedJobId)) return;
    generateSkills(selectedJobId);
  }, [activeTab, selectedJobId, rubrics, selectedDescription, safeCriteria.length, rubricDrafts]);

  const handleAddCriterion = (e) => {
    e.preventDefault();
    if (isSuggesting || !newCriterionName.trim() || !selectedJobId) return;

    setDraft([...safeCriteria, {
      id: Date.now(), name: newCriterionName.trim(),
      description: newCriterionCategory, maxPoints: Number(newCriterionPoints),
    }]);
    setNewCriterionName("");
    setNewCriterionPoints(10);
    setRubricPublishedNotice("");
  };

  const handleStartEditCriterion = (criterion) => {
    setEditingCriterionId(criterion.id);
    setEditCriterionName(criterion.name);
    setEditCriterionCategory(skillCategory(criterion.description));
    setEditCriterionPoints(criterion.maxPoints);
  };

  const handleSaveEditCriterion = (criterionId) => {
    if (isSuggesting || !editCriterionName.trim() || !selectedJobId) return;

    const updatedCriteria = safeCriteria.map((c) =>
      c.id === criterionId
        ? {
            ...c,
            name: editCriterionName.trim(),
            description: editCriterionCategory,
            maxPoints: Math.max(1, Number(editCriterionPoints) || 1),
          }
        : c
    );

    setDraft(updatedCriteria);

    setEditingCriterionId(null);
    setRubricPublishedNotice(
      "Updated criterion. Click 'Save Criteria to AI' if you want to re-submit the updated rubric to AI."
    );
  };

  const handleDeleteCriterion = (criterionId) => {
    if (isSuggesting || !selectedJobId) return;

    const updatedCriteria = safeCriteria.filter((c) => c.id !== criterionId);
    setDraft(updatedCriteria);
    if (editingCriterionId === criterionId) setEditingCriterionId(null);
    setRubricPublishedNotice("");
  };

  const handleRebalanceMarks = () => {
    if (isSuggesting || !safeCriteria.length) return;
    setDraft(rebalanceCriteria(safeCriteria));
    setRubricPublishedNotice("Marks rebalanced proportionally to total 100. Review and save the rubric.");
  };

  // Criteria edits above stay as a local draft until HR presses "Save Criteria to AI".
  // Saving creates a NEW rubric version on the server (v1.0 -> v1.1), so older
  // screenings still show which version they were scored against.
  const handlePublishRubricToAi = async () => {
    if (!selectedJobId || isSuggesting || safeCriteria.length === 0) return;
    if (safeCriteria.length > 15) {
      setRubricPublishedNotice("Choose up to 15 criteria before publishing the rubric.");
      return;
    }
    if (totalPoints !== 100 || safeCriteria.some(c => !Number.isInteger(Number(c.maxPoints)) || Number(c.maxPoints) < 1)) {
      setRubricPublishedNotice("Every criterion needs positive whole-number marks, with a total of 100. Edit the marks or click Rebalance to 100.");
      return;
    }
    try {
      const saved = await api.publishRubric(
        selectedJobId,
        safeCriteria.map((c) => ({ name: c.name, description: c.description || "", maxPoints: Number(c.maxPoints) }))
      );
      setRubrics(prev => ({...prev, [selectedJobId]: saved}));
      setRubricDrafts(prev => { const next = {...prev}; delete next[selectedJobId]; return next; });
      setSuggestionNotices(prev => ({...prev, [selectedJobId]: ""}));
      setRubricPublishedNotice(
        `Saved ${safeCriteria.length} criteria (${totalPoints} pts) for ${activeRubric.jobTitle} as rubric ${saved.version}. AI CV Screening will now evaluate CVs using these criteria.`
      );
    } catch (err) {
      setRubricPublishedNotice(err.message);
    }
  };

  const handleDeleteSubmittedRubric = async () => {
    if (!selectedJobId) return;
    try {
      const saved = await api.unpublishRubric(selectedJobId);
      setRubrics({ ...rubrics, [selectedJobId]: saved });
      setAiSummaryResult(null);
      setBatchAiResults([]);
      setRubricPublishedNotice(
        `Deleted submitted AI rubric for ${activeRubric.jobTitle}. You can edit criteria and submit again anytime.`
      );
    } catch (err) {
      setRubricPublishedNotice(err.message);
    }
  };

  // =========================================================================
  // AI CV SCREENING VIA OLLAMA qwen3:4b (SAVES FULL BREAKDOWN & SUMMARY)
  // =========================================================================
  const applicantsForSelectedJob = safeApplications.filter(
    (app) => app.jobId === selectedJobId
  );

  // Runs the backend AI pipeline for ONE application:
  // anonymise -> qwen3:4b evidence -> verify quotes -> backend calculates marks -> saved in PostgreSQL
  const runAiScreenForApplication = async (targetApplicant) => {
    if (!targetApplicant) return null;
    const jobRecord = safeJobs.find((j) => j.id === targetApplicant.jobId);
    const roleTitle = jobRecord?.title || rubrics[targetApplicant.jobId]?.jobTitle || targetApplicant.jobId;

    setRbacNotice("");
    setIsScanningAi(true);
    try {
      const updated = await api.screenOne(targetApplicant.id);
      replaceApplication(updated);
      return toScreeningResult(updated, roleTitle);
    } catch (err) {
      setRbacNotice(err.message);
      return null;
    } finally {
      setIsScanningAi(false);
    }
  };

  const handleScanSingleCv = async () => {
    if (applicantsForSelectedJob.length === 0 || publishedCriteria.length === 0 || publishedTotalPoints !== 100) return;

    const targetApplicant =
      applicantsForSelectedJob.find((a) => a.id === selectedApplicantId) ||
      applicantsForSelectedJob[0];

    setBatchAiResults([]);
    const result = await runAiScreenForApplication(targetApplicant);
    if (result) setAiSummaryResult(result);
  };

  // Screens every CV for the selected role on the server (one by one) and shows them ranked.
  // Ranking helps HR prioritise reading; it never shortlists or rejects anyone by itself.
  const handleScanAllCvsForRole = async () => {
    if (applicantsForSelectedJob.length === 0 || publishedCriteria.length === 0 || publishedTotalPoints !== 100) return;

    setIsScanningAi(true);
    setAiSummaryResult(null);
    try {
      const { results: updatedApps, failures } = await api.screenAll(selectedJobId);
      setRbacNotice(failures.length ? failures.map(f => f.candidateCode + ": " + f.error).join("; ") : "Batch screening complete.");
      updatedApps.forEach(replaceApplication);
      setBatchAiResults(updatedApps.map((a) => toScreeningResult(a, activeRubric.jobTitle)));
    } catch (err) {
      setRbacNotice(err.message);
    } finally {
      setIsScanningAi(false);
    }
  };

  // =========================================================================
  // CANDIDATE PROFILE VIEW DATA (WHEN HR CLICKS "VIEW PROFILE")
  // =========================================================================
  const viewedCandidate = viewingCandidateId
    ? safeApplications.find((app) => app.id === viewingCandidateId)
    : null;

  const viewedJobObj = viewedCandidate
    ? safeJobs.find((j) => j.id === viewedCandidate.jobId)
    : null;

  const viewedRubric = viewedCandidate
    ? rubrics[viewedCandidate.jobId] || {
        jobTitle: viewedJobObj?.title || viewedCandidate.jobId,
        version: "v1.0",
        criteria: [],
      }
    : null;

  // Build breakdown either from saved AI scan or preview rubric criteria
  const profileBreakdown = viewedCandidate
    ? Array.isArray(viewedCandidate.aiBreakdown) && viewedCandidate.aiBreakdown.length > 0
      ? viewedCandidate.aiBreakdown
      : (viewedRubric?.criteria || []).map((c) => ({
          criterionName: c.name,
          awarded: 0,
          maxPoints: Number(c.maxPoints || 0),
          evidence: `Not scanned yet — click "Run AI Screen" to evaluate against "${c.name}".`,
        }))
    : [];

  const profileTotalMax =
    typeof viewedCandidate?.aiMaxScore === "number" && viewedCandidate.aiMaxScore > 0
      ? viewedCandidate.aiMaxScore
      : profileBreakdown.reduce((sum, item) => sum + Number(item.maxPoints || 0), 0);

  const profileTotalScore =
    typeof viewedCandidate?.aiScore === "number" ? viewedCandidate.aiScore : 0;

  const hasBeenAiScreened =
    typeof viewedCandidate?.aiScore === "number" && profileTotalMax > 0;

  const matchPercentage = hasBeenAiScreened
    ? Math.round((profileTotalScore / profileTotalMax) * 100)
    : 0;

  const matchLabel = !hasBeenAiScreened
    ? "Pending AI Scan"
    : matchPercentage >= 80
    ? "Excellent Match"
    : matchPercentage >= 60
    ? "Good Match"
    : "Partial Match";

  const matchRingColor = !hasBeenAiScreened
    ? "#94a3b8"
    : matchPercentage >= 80
    ? "#16a34a"
    : matchPercentage >= 60
    ? "#d97706"
    : "#d90429";

  // Show the skills actually returned and checked by the screening backend.
  const extractedSkillTags = extractedSkills(viewedCandidate);

  const handleOverrideMark = async (applicationId, criterionId, points, reason) => {
    if (currentUser?.role !== "hr") throw new Error("Only HR can override screening marks.");
    const updated = await api.overrideMark(applicationId, criterionId, points, reason);
    replaceApplication(updated);
    setAiSummaryResult(prev => prev?.applicationId === applicationId
      ? toScreeningResult(updated, prev.jobTitle) : prev);
    setBatchAiResults(prev => prev.map(result => result.applicationId === applicationId
      ? toScreeningResult(updated, result.jobTitle) : result)
      .sort((a,b) => b.score - a.score));
  };

  // Filtered candidates list for the Candidates directory tab
  const filteredApplications = safeApplications.filter((app) => {
    const jobObj = safeJobs.find((j) => j.id === app.jobId);
    const matchesSearch =
      !candidateSearchQuery.trim() ||
      app.candidateCode?.toLowerCase().includes(candidateSearchQuery.toLowerCase()) ||
      (jobObj?.title || app.jobId).toLowerCase().includes(candidateSearchQuery.toLowerCase());

    const matchesStatus =
      candidateStatusFilter === "all" || screeningStage(app) === candidateStatusFilter || (candidateStatusFilter==="interview" && app.status==="shortlisted");

    return matchesSearch && matchesStatus;
  });

  return (
    <section className="section-block" style={{ background: "#f8fafc", minHeight: "80vh" }}>
      <div className="container">
        {/* Greeting Header */}
        {activeTab !== "hr-pipeline" && <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div>
            <h1 className="section-title" style={{ fontSize: 28, marginBottom: 4 }}>
              Welcome back, {currentUser?.fullName?.split(" ")[0] || "HR"}! 👋
            </h1>
            <p className="step-desc">
              HR Workspace ({currentUser?.username}) — Live recruitment metrics, rubrics &amp; AI summaries.
            </p>
          </div>
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              padding: "8px 14px",
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {new Date().toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </div>
        </div>}

        {/* 1. LIVE HR DASHBOARD */}
        {activeTab === "hr-dashboard" && (
          <DashboardTab
            hiredThisMonthCount={hiredThisMonthCount}
            setActiveTab={setActiveTab}
            setViewingCandidateId={setViewingCandidateId}
            shortlistedCount={shortlistedCount}
            totalApplicantsCount={totalApplicantsCount}
            totalVacanciesCount={totalVacanciesCount}
          />
        )}

        {/* 2A. CANDIDATE ANONYMOUS MATCH PROFILE VIEW (WHEN "VIEW PROFILE" IS CLICKED) */}
        {activeTab === "hr-candidates" && viewedCandidate && (
          <CandidateProfileView
            key={viewedCandidate.id}
            extractedSkillTags={extractedSkillTags}
            handleOverrideMark={handleOverrideMark}
            handleSaveHrNote={handleSaveHrNote}
            handleUpdateApplicationStatus={handleUpdateApplicationStatus}
            hasBeenAiScreened={hasBeenAiScreened}
            highlightedEvidence={highlightedEvidence}
            hrNoteDraft={hrNoteDraft}
            isScanningAi={isScanningAi}
            matchLabel={matchLabel}
            matchPercentage={matchPercentage}
            matchRingColor={matchRingColor}
            profileBreakdown={profileBreakdown}
            profileSubTab={profileSubTab}
            profileTotalMax={profileTotalMax}
            profileTotalScore={profileTotalScore}
            rbacNotice={rbacNotice}
            runAiScreenForApplication={runAiScreenForApplication}
            setHighlightedEvidence={setHighlightedEvidence}
            setHrNoteDraft={setHrNoteDraft}
            setProfileSubTab={setProfileSubTab}
            setShowAnonymisedCvModal={setShowAnonymisedCvModal}
            setViewingCandidateId={setViewingCandidateId}
            showAnonymisedCvModal={showAnonymisedCvModal}
            viewedCandidate={viewedCandidate}
            viewedJobObj={viewedJobObj}
            viewedRubric={viewedRubric}
          />
        )}

        {/* 2B. CANDIDATES DIRECTORY LIST (WITH VIEW PROFILE, SHORTLIST & REJECT) */}
        {activeTab === "hr-candidates" && !viewedCandidate && (
          <CandidatesTab
            candidateSearchQuery={candidateSearchQuery}
            candidateStatusFilter={candidateStatusFilter}
            currentUser={currentUser}
            filteredApplications={filteredApplications}
            handleOpenCandidateProfile={handleOpenCandidateProfile}
            handleUpdateApplicationStatus={handleUpdateApplicationStatus}
            rbacNotice={rbacNotice}
            safeJobs={safeJobs}
            setCandidateSearchQuery={setCandidateSearchQuery}
            setCandidateStatusFilter={setCandidateStatusFilter}
          />
        )}

        {/* 3. JOB-SPECIFIC RUBRIC BUILDER */}
        {activeTab === "hr-rubric" && (
          <RubricBuilderTab
            activeRubric={activeRubric}
            publishedCriteria={publishedCriteria}
            publishedTotalPoints={publishedTotalPoints}
            selectedDescription={selectedDescription}
            isSuggesting={isSuggesting}
            newCriterionCategory={newCriterionCategory}
            setNewCriterionCategory={setNewCriterionCategory}
            editCriterionCategory={editCriterionCategory}
            setEditCriterionCategory={setEditCriterionCategory}
            editCriterionName={editCriterionName}
            editCriterionPoints={editCriterionPoints}
            editingCriterionId={editingCriterionId}
            handleAddCriterion={handleAddCriterion}
            handleDeleteCriterion={handleDeleteCriterion}
            handleDeleteSubmittedRubric={handleDeleteSubmittedRubric}
            handlePublishRubricToAi={handlePublishRubricToAi}
            handleSuggestSkills={handleSuggestSkills}
            handleRebalanceMarks={handleRebalanceMarks}
            handleSaveEditCriterion={handleSaveEditCriterion}
            handleStartEditCriterion={handleStartEditCriterion}
            jobOptions={jobOptions}
            newCriterionName={newCriterionName}
            newCriterionPoints={newCriterionPoints}
            rubricPublishedNotice={rubricPublishedNotice || suggestionNotices[selectedJobId] || ""}
            safeCriteria={safeCriteria}
            selectedJobId={selectedJobId}
            setAiSummaryResult={setAiSummaryResult}
            setBatchAiResults={setBatchAiResults}
            setEditCriterionName={setEditCriterionName}
            setEditCriterionPoints={setEditCriterionPoints}
            setEditingCriterionId={setEditingCriterionId}
            setNewCriterionName={setNewCriterionName}
            setNewCriterionPoints={setNewCriterionPoints}
            setRubricPublishedNotice={setRubricPublishedNotice}
            setSelectedJobId={setSelectedJobId}
            totalPoints={totalPoints}
          />
        )}

        {/* 4. AI SCREENING & SUMMARY (BLIND CANDIDATE IDs + OLLAMA qwen3:4b) */}
        {activeTab === "hr-screening" && (
          <>
          {rbacNotice && <p role="status" className="step-desc">{rbacNotice}</p>}
          <ScreeningTab
            activeRubric={activeRubric}
            aiSummaryResult={aiSummaryResult}
            applicantsForSelectedJob={applicantsForSelectedJob}
            batchAiResults={batchAiResults}
            handleOpenCandidateProfile={handleOpenCandidateProfile}
            handleScanAllCvsForRole={handleScanAllCvsForRole}
            handleScanSingleCv={handleScanSingleCv}
            isScanningAi={isScanningAi}
            jobOptions={jobOptions}
            safeCriteria={publishedCriteria}
            selectedApplicantId={selectedApplicantId}
            selectedJobId={selectedJobId}
            setActiveTab={setActiveTab}
            setAiSummaryResult={setAiSummaryResult}
            setBatchAiResults={setBatchAiResults}
            setSelectedApplicantId={setSelectedApplicantId}
            setSelectedJobId={setSelectedJobId}
            totalPoints={publishedTotalPoints}
          />
          </>
        )}

        {/* 5. HR JOBS MANAGEMENT */}
        {activeTab === "hr-jobs" && (
          <ManageJobsTab
            currentUser={currentUser}
            editJobDraft={editJobDraft}
            editingJobId={editingJobId}
            handleCreateJob={handleCreateJob}
            handleDeleteJob={handleDeleteJob}
            handleSaveEditJob={handleSaveEditJob}
            handleStartEditJob={handleStartEditJob}
            newJobDepartment={newJobDepartment}
            newJobDescription={newJobDescription}
            newJobLocation={newJobLocation}
            newJobTitle={newJobTitle}
            newJobType={newJobType}
            rbacNotice={rbacNotice}
            safeApplications={safeApplications}
            safeJobs={safeJobs}
            setEditJobDraft={setEditJobDraft}
            setEditingJobId={setEditingJobId}
            setNewJobDepartment={setNewJobDepartment}
            setNewJobDescription={setNewJobDescription}
            setNewJobLocation={setNewJobLocation}
            setNewJobTitle={setNewJobTitle}
            setNewJobType={setNewJobType}
          />
        )}

        {/* 6. HR PIPELINE TAB */}
        {activeTab === "hr-pipeline" && (
          <PipelineTab applications={safeApplications} jobs={safeJobs} onMove={handleUpdateApplicationStatus}
            onScan={runAiScreenForApplication} notice={rbacNotice}
            onRefresh={async () => { const fresh = await api.listApplications(); setApplications(fresh); return fresh; }}
            onProfile={(id, tab) => { handleOpenCandidateProfile(id); setProfileSubTab(tab); setActiveTab("hr-candidates"); }} />
        )}
      </div>
    </section>
  );
}