// Manage jobs: create, edit and close vacancies.
// Part of the HR workspace (see ../HrWorkspacePage.jsx, which owns the state and passes it in as props).
import React from "react";
import { Plus, Trash2, Pencil, Save, X } from "lucide-react";

export default function ManageJobsTab({
  currentUser,
  editJobDraft,
  editingJobId,
  handleCreateJob,
  handleDeleteJob,
  handleSaveEditJob,
  handleStartEditJob,
  newJobDepartment,
  newJobDescription,
  newJobLocation,
  newJobTitle,
  newJobType,
  rbacNotice,
  safeApplications,
  safeJobs,
  setEditJobDraft,
  setEditingJobId,
  setNewJobDepartment,
  setNewJobDescription,
  setNewJobLocation,
  setNewJobTitle,
  setNewJobType,
}) {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className="job-card" style={{ padding: 26 }}>
        <h2 className="job-title" style={{ fontSize: 20, marginBottom: 6 }}>
          Manage Job Openings (HR)
        </h2>
        <p className="step-desc" style={{ marginBottom: 16 }}>
          Create new roles, edit descriptions or details, and delete jobs ({currentUser?.username}).
        </p>

        {rbacNotice && (
          <div
            style={{
              background: "#fdeef0",
              color: "#b91c1c",
              padding: "10px 14px",
              borderRadius: 8,
              marginBottom: 16,
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            {rbacNotice}
          </div>
        )}

        <form
          onSubmit={handleCreateJob}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
            padding: 16,
            borderRadius: 10,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            marginBottom: 22,
          }}
        >
          <input
            type="text"
            required
            placeholder="Job title (e.g. Backend Engineer)"
            value={newJobTitle}
            onChange={(e) => setNewJobTitle(e.target.value)}
            style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
          />

          <input
            type="text"
            placeholder="Department"
            value={newJobDepartment}
            onChange={(e) => setNewJobDepartment(e.target.value)}
            style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
          />

          <input
            type="text"
            placeholder="Location"
            value={newJobLocation}
            onChange={(e) => setNewJobLocation(e.target.value)}
            style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
          />

          <select
            value={newJobType}
            onChange={(e) => setNewJobType(e.target.value)}
            style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontWeight: 600 }}
          >
            <option value="Full-time">Full-time</option>
            <option value="Internship">Internship</option>
            <option value="Contract">Contract</option>
          </select>

          <textarea
            rows={5}
            required
            placeholder="Job description, responsibilities & requirements..."
            value={newJobDescription}
            onChange={(e) => setNewJobDescription(e.target.value)}
            style={{
              gridColumn: "1 / -1",
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
            }}
          />

          <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn-red">
              <Plus size={16} />
              <span>Add Job</span>
            </button>
          </div>
        </form>

        <div style={{ display: "grid", gap: 12 }}>
          {safeJobs.map((job) => {
            const isEditing = editingJobId === job.id;
            const applicantCountForJob = safeApplications.filter(
              (app) => app.jobId === job.id
            ).length;

            return (
              <div
                key={job.id}
                style={{
                  padding: 16,
                  borderRadius: 10,
                  border: "1px solid #e2e8f0",
                  background: "#ffffff",
                }}
              >
                {isEditing ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                        gap: 10,
                      }}
                    >
                      <input
                        type="text"
                        value={editJobDraft.title}
                        onChange={(e) =>
                          setEditJobDraft({ ...editJobDraft, title: e.target.value })
                        }
                        placeholder="Job title"
                        style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                      />
                      <input
                        type="text"
                        value={editJobDraft.department}
                        onChange={(e) =>
                          setEditJobDraft({ ...editJobDraft, department: e.target.value })
                        }
                        placeholder="Department"
                        style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                      />
                      <input
                        type="text"
                        value={editJobDraft.location}
                        onChange={(e) =>
                          setEditJobDraft({ ...editJobDraft, location: e.target.value })
                        }
                        placeholder="Location"
                        style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                      />
                      <select
                        value={editJobDraft.type}
                        onChange={(e) =>
                          setEditJobDraft({ ...editJobDraft, type: e.target.value })
                        }
                        style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1", fontWeight: 600 }}
                      >
                        <option value="Full-time">Full-time</option>
                        <option value="Internship">Internship</option>
                        <option value="Contract">Contract</option>
                      </select>
                    </div>

                    <textarea
                      rows={3}
                      value={editJobDraft.description}
                      onChange={(e) =>
                        setEditJobDraft({ ...editJobDraft, description: e.target.value })
                      }
                      placeholder="Edit job description..."
                      style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                    />

                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="btn-red"
                        style={{ padding: "6px 12px", fontSize: 13 }}
                        onClick={() => handleSaveEditJob(job.id)}
                      >
                        <Save size={14} />
                        <span>Save Changes</span>
                      </button>
                      <button
                        type="button"
                        className="signin-btn"
                        style={{ padding: "6px 12px", fontSize: 13 }}
                        onClick={() => setEditingJobId(null)}
                      >
                        <X size={14} />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: 12,
                    }}
                  >
                    <div style={{ maxWidth: 680 }}>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{job.title}</div>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                        {job.department} • {job.location} • {job.type} •{" "}
                        <strong>{applicantCountForJob}</strong> applicant(s)
                      </div>
                      <p style={{ fontSize: 13, color: "#334155", marginTop: 8, marginBottom: 0 }}>
                        {job.description || "No job description added yet."}
                      </p>
                    </div>

                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="signin-btn"
                        style={{ padding: "6px 12px", fontSize: 13 }}
                        onClick={() => handleStartEditJob(job)}
                      >
                        <Pencil size={14} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="signin-btn"
                        style={{ padding: "6px 12px", fontSize: 13, color: "#b91c1c" }}
                        onClick={() => handleDeleteJob(job.id)}
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
