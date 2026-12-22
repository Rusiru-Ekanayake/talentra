// /api/rubrics -> staff can read; only HR can publish or withdraw a rubric
import { Router } from "express";
import { listRubrics, publishRubric, unpublishRubric, rubricSchema } from "../controllers/rubricController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";

export const rubricRoutes = Router();
rubricRoutes.use(requireAuth, requireRole("hr", "interviewer", "hiring_manager", "management"));
rubricRoutes.get("/", listRubrics);
rubricRoutes.put("/:jobId", requireRole("hr"), validateBody(rubricSchema), publishRubric);
rubricRoutes.post("/:jobId/unpublish", requireRole("hr"), unpublishRubric);
