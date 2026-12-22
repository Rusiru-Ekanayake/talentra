// /api/applications -> who can do what is decided HERE on the server, not in React.
import { Router } from "express";
import {
  listApplications, createApplication, downloadOriginalCv, updateStatus, addNote,
  applySchema, statusSchema, noteSchema,
} from "../controllers/applicationController.js";
import { screenOne, overrideCriterion, overrideSchema } from "../controllers/screeningController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { cvUpload } from "../middleware/cvUpload.js";

export const applicationRoutes = Router();
applicationRoutes.use(requireAuth);
applicationRoutes.get("/", listApplications);   // controller filters by role (candidate sees own only)
// cvUpload runs first: it saves + reads the PDF, then validateBody checks jobId
applicationRoutes.post("/", requireRole("candidate"), cvUpload, validateBody(applySchema), createApplication);
applicationRoutes.patch("/:id/status", requireRole("hr", "hiring_manager"), validateBody(statusSchema), updateStatus);
applicationRoutes.post("/:id/notes", requireRole("hr", "hiring_manager"), validateBody(noteSchema), addNote);
applicationRoutes.post("/:id/screen", requireRole("hr"), screenOne);
applicationRoutes.patch("/:id/criteria/:criterionId", requireRole("hr"), validateBody(overrideSchema), overrideCriterion);
applicationRoutes.get("/:id/cv", requireRole("hr", "hiring_manager"), downloadOriginalCv);
