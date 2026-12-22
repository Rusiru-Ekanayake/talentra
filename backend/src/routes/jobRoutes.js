// /api/jobs  -> public list; HR-only create / edit / close
import { Router } from "express";
import { listJobs, createJob, updateJob, closeJob, jobSchema } from "../controllers/jobController.js";
import { screenAllForJob } from "../controllers/screeningController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";

export const jobRoutes = Router();
jobRoutes.get("/", listJobs);
jobRoutes.post("/", requireAuth, requireRole("hr"), validateBody(jobSchema), createJob);
jobRoutes.put("/:id", requireAuth, requireRole("hr"), validateBody(jobSchema), updateJob);
jobRoutes.delete("/:id", requireAuth, requireRole("hr"), closeJob);
jobRoutes.post("/:jobId/screen-all", requireAuth, requireRole("hr"), screenAllForJob);
