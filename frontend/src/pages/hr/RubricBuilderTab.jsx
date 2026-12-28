// Rubric builder: add, edit, delete criteria for a job and publish a new rubric version to the AI.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React from "react";
import { Plus, Trash2, Pencil, Save, X, Check, ShieldCheck } from "lucide-react";
import { formatTime } from "./hrHelpers";
import { skillCategory } from "./jobSkillDraft.js";

export default function RubricBuilderTab({
  activeRubric,
  publishedCriteria,
  publishedTotalPoints,
  selectedDescription,
  isSuggesting,
  newCriterionCategory,
  setNewCriterionCategory,
  editCriterionCategory,
  setEditCriterionCategory,
  editCriterionName,
  editCriterionPoints,
  editingCriterionId,
  handleAddCriterion,
  handleDeleteCriterion,
  handleDeleteSubmittedRubric,
  handlePublishRubricToAi,
  handleSuggestSkills,
  handleRebalanceMarks,
  handleSaveEditCriterion,
  handleStartEditCriterion,
  jobOptions,
  newCriterionName,
  newCriterionPoints,
  rubricPublishedNotice,
  safeCriteria,
  selectedJobId,
  setAiSummaryResult,
  setBatchAiResults,
  setEditCriterionName,
  setEditCriterionPoints,
  setEditingCriterionId,
  setNewCriterionName,
  setNewCriterionPoints,
  setRubricPublishedNotice,
  setSelectedJobId,
  totalPoints,
}) {
  return (
    <div className="job-card" style={{ padding: 26 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h2 className="job-title" style={{ fontSize: 20 }}>
            CV Screening Rubric
          </h2>
          <p className="step-desc">
            Review must-have and nice-to-have skills extracted from the saved job description. Edit the criteria and marks before publishing them for CV screening.
          </p>
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4 }}>
            Job Role:
          </label>
          <select
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value);
              setAiSummaryResult(null);
              setBatchAiResults([]);
              setRubricPublishedNotice("");
              setEditingCriterionId(null);
            }}
            style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontWeight: 600 }}
          >
            {jobOptions.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        style={{
          background: "#fff3f5",
          border: "1px dashed #d90429",
          borderRadius: 10,
          padding: 14,
          marginBottom: 18,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ShieldCheck size={20} color="#d90429" />
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {activeRubric.isPublishedToAi
              ? `Active in AI Screening: ${publishedCriteria.length} criteria (${publishedTotalPoints} pts) saved for ${activeRubric.jobTitle}`
              : `Save the ${safeCriteria.length} criteria below so AI can scan CVs for ${activeRubric.jobTitle}`}
          </span>
        </div>
        <button
          type="button"
          className="btn-red"
          style={{ padding: "7px 14px", fontSize: 13 }}
          onClick={handlePublishRubricToAi}
          disabled={isSuggesting || safeCriteria.length === 0 || safeCriteria.length > 15 || totalPoints !== 100 || safeCriteria.some(c => !Number.isInteger(Number(c.maxPoints)) || Number(c.maxPoints) < 1)}
        >
          <Check size={15} />
          <span>Save Criteria to AI</span>
        </button>
      </div>

      <details style={{marginBottom:12, color:"#475569", fontSize:13}}>
        <summary>Saved job description</summary>
        <div style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere", padding:12, background:"#f8fafc", borderRadius:8}}>{selectedDescription || "No description saved. Add one in Manage Job Openings."}</div>
      </details>
      <button type="button" className="view-role-btn" style={{marginBottom:14}} onClick={handleSuggestSkills}
        disabled={isSuggesting || !selectedDescription.trim()}>
        {isSuggesting ? "Extracting skills with Qwen..." : safeCriteria.length ? "Regenerate skills from job description" : "Suggest job skills with AI"}
      </button>
      {safeCriteria.length > 0 && (
        <button type="button" className="view-role-btn" style={{margin:"0 0 14px 12px"}} onClick={handleRebalanceMarks} disabled={isSuggesting}>Rebalance to 100</button>
      )}
      {safeCriteria.length > 0 && totalPoints !== 100 && <p role="status" className="step-desc">Total must be exactly 100 marks before publishing. Edit the marks or use Rebalance to 100.</p>}
      {safeCriteria.length > 15 && <p role="status" className="step-desc">Keep up to 15 criteria to enable publication.</p>}
      {rubricPublishedNotice && (
        <div
          style={{
            background: "#ecfdf5",
            color: "#065f46",
            border: "1px solid #a7f3d0",
            padding: "10px 14px",
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {rubricPublishedNotice}
        </div>
      )}

      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
          <span>Criteria for {activeRubric.jobTitle}</span>
          <span style={{ color: totalPoints === 100 ? "#16a34a" : "#d90429" }}>
            Total Points: {totalPoints} / 100
          </span>
        </div>

        {!safeCriteria.length && !isSuggesting && <p className="step-desc">No criteria yet. Generate skills from the description or add them manually.</p>}
        {["Must-have", "Nice-to-have"].map(category => {
          const items = safeCriteria.filter(c => skillCategory(c.description) === category);
          if (!items.length) return null;
          return <div key={category} style={{marginBottom:14}}>
          <h3 style={{fontSize:14, margin:"8px 0", color:"#334155"}}>{category} ({items.length})</h3>
          {items.map((c) => {
          const isEditingCriterion = editingCriterionId === c.id;
          return (
            <div
              key={c.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                padding: "10px 14px",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                marginBottom: 8,
                background: "#ffffff",
              }}
            >
              {isEditingCriterion ? (
                <>
                  <div style={{ display: "flex", gap: 8, flex: 1, minWidth: 240, flexWrap: "wrap" }}>
                    <input
                      type="text"
                      value={editCriterionName}
                      disabled={isSuggesting}
                      onChange={(e) => setEditCriterionName(e.target.value)}
                      style={{ flex: 1, minWidth: 180, padding: "6px 10px", borderRadius: 6, border: "1px solid #cbd5e1" }}
                    />
                    <select aria-label="Skill category" value={editCriterionCategory} disabled={isSuggesting} onChange={e => setEditCriterionCategory(e.target.value)}>
                      <option>Must-have</option><option>Nice-to-have</option>
                    </select>
                    <input
                      type="number"
                      disabled={isSuggesting}
                      min="1"
                      max="100"
                      value={editCriterionPoints}
                      onChange={(e) => setEditCriterionPoints(e.target.value)}
                      style={{ width: 80, padding: "6px 10px", borderRadius: 6, border: "1px solid #cbd5e1" }}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn-red"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      disabled={isSuggesting}
                      onClick={() => handleSaveEditCriterion(c.id)}
                    >
                      <Save size={13} />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      className="signin-btn"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => setEditingCriterionId(null)}
                    >
                      <X size={13} />
                      <span>Cancel</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      style={{
                        background: "#fdeef0",
                        color: "#d90429",
                        padding: "3px 10px",
                        borderRadius: 999,
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      {c.maxPoints} pts
                    </span>
                    <button
                      type="button"
                      disabled={isSuggesting}
                      onClick={() => handleStartEditCriterion(c)}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "#475569" }}
                      title="Edit criterion"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={isSuggesting}
                      onClick={() => handleDeleteCriterion(c.id)}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
                      title="Delete criterion"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
          </div>;
        })}
      </div>

      <form onSubmit={handleAddCriterion} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
          type="text"
          placeholder="Add new rubric criterion..."
          value={newCriterionName}
          disabled={isSuggesting}
          onChange={(e) => setNewCriterionName(e.target.value)}
          style={{ flex: 1, minWidth: 220, padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
        />
        <select aria-label="New skill category" value={newCriterionCategory} disabled={isSuggesting} onChange={e => setNewCriterionCategory(e.target.value)}>
          <option>Must-have</option><option>Nice-to-have</option>
        </select>
        <input
          type="number"
          disabled={isSuggesting}
          min="1"
          max="100"
          value={newCriterionPoints}
          onChange={(e) => setNewCriterionPoints(e.target.value)}
          style={{ width: 90, padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
        />
        <button type="submit" className="btn-red" disabled={isSuggesting}>
          <Plus size={16} />
          <span>Add Criterion</span>
        </button>
      </form>

      {/* Submitted Marking Rubric Viewer */}
      <div
        style={{
          marginTop: 22,
          padding: 16,
          borderRadius: 10,
          border: "1px solid #e2e8f0",
          background: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 10,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              Submitted Marking Rubric for AI ({activeRubric.jobTitle})
            </div>
            <div style={{ fontSize: 12, color: "#64748b" }}>
              {activeRubric.isPublishedToAi
                ? `Submitted at ${formatTime(activeRubric.publishedAt)} • ${publishedCriteria.length} criteria • ${publishedTotalPoints} total pts`
                : "Not currently submitted to AI. Click 'Save Criteria to AI' above to submit."}
            </div>
          </div>

          {activeRubric.isPublishedToAi && (
            <button
              type="button"
              className="signin-btn"
              style={{ padding: "6px 12px", fontSize: 12, color: "#b91c1c" }}
              onClick={handleDeleteSubmittedRubric}
            >
              <Trash2 size={14} />
              <span>Delete Submitted Rubric</span>
            </button>
          )}
        </div>

        {activeRubric.isPublishedToAi ? (
          <div style={{ display: "grid", gap: 6 }}>
            {publishedCriteria.map((c, idx) => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                  padding: "6px 10px",
                  background: "#f8fafc",
                  borderRadius: 6,
                }}
              >
                <span>
                  <strong>{idx + 1}.</strong> {c.name} · {skillCategory(c.description)}
                </span>
                <span style={{ fontWeight: 700 }}>{c.maxPoints} pts</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="step-desc" style={{ marginBottom: 0 }}>
            No active AI submission for this role right now. Edit your criteria above and click{" "}
            <strong>Save Criteria to AI</strong> whenever ready.
          </p>
        )}
      </div>
    </div>
  );
}
