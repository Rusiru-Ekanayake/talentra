import { anonymiseCv, containsDirectIdentifiers } from "./ai/anonymiser.js";
import { verifyEvidence } from "./ai/evidenceVerifier.js";
import { skillCategory, insufficientEvidence } from "./interviewAssessment.js";

export function blindText(value,name="") {
  const text=anonymiseCv(value||"",String(name||"").split(/\s+/)).text;
  return containsDirectIdentifiers(text) ? "" : text;
}
export function shapeCvSkills(rows,name,cvText) {
  return rows.map(c=>{
    const evidence=blindText(c.evidence_quote,name);
    const verified=c.evidence_status==="verified"&&evidence.trim()&&(cvText===undefined||verifyEvidence(evidence,cvText)==="verified");
    const skill={id:c.id,name:c.name,description:c.description,maxPoints:c.max_points,
      category:skillCategory(c.description),evidenceStatus:verified?"verified":["verified","needs_review"].includes(c.evidence_status)?"needs_review":"not_found",
      evidence:verified?evidence:"",rating:c.rating??null,awarded:c.awarded??null};
    return {...skill,insufficient:insufficientEvidence(skill)};
  });
}

export async function loadInterviewCv(db,interview) {
  const {rows:[screening]}=await db.query(`SELECT id,total_awarded,total_max,summary,anonymised_text,skills
    FROM screenings WHERE application_id=$1 AND rubric_id=$2
    AND ($3::int IS NULL OR id=$3) ORDER BY created_at DESC,id DESC LIMIT 1`,
    [interview.application_id,interview.rubric_id,interview.screening_id??null]);
  if(!screening)return null;
  const {rows}=await db.query(`SELECT c.id,c.name,c.description,c.max_points,sc.evidence_status,sc.evidence_quote,
    sc.rating,COALESCE(sc.hr_override,sc.awarded) AS awarded
    FROM rubric_criteria c LEFT JOIN screening_criteria sc ON sc.criterion_id=c.id AND sc.screening_id=$2
    WHERE c.rubric_id=$1 ORDER BY c.position,c.id`,[interview.rubric_id,screening.id]);
  const anonymisedCv=blindText(screening.anonymised_text,interview.candidate_name);
  return {screeningId:screening.id,score:screening.total_awarded,max:screening.total_max,
    summary:blindText(screening.summary,interview.candidate_name),anonymisedCv,
    extractedSkills:(screening.skills||[]).map(s=>blindText(s,interview.candidate_name)).filter(Boolean),
    skills:shapeCvSkills(rows,interview.candidate_name,anonymisedCv)};
}
