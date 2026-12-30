// Separate publication is retired; keep the old route explicit for older clients.
import { rubricCriteriaSchema } from "./rubricController.js";
export const interviewRubricSchema = rubricCriteriaSchema;
export async function publishInterviewRubric(req,res) {
  return res.status(403).json({error:"Interview assessment uses the HR-approved screening rubric. Only HR can publish a new vacancy rubric."});
}
