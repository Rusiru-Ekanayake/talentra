import { z } from "zod";
import { createHash } from "node:crypto";

// Assessment rows reference the exact original CV skill and its fixed maximum.
export function skillCategory(description = "") {
  return /^(desirable|nice.to.have|preferred)\b/i.test(description) ? "Nice-to-have" : "Must-have";
}
export function screeningRatio(skill) {
  return Number.isFinite(skill.awarded)&&skill.maxPoints>0 ? skill.awarded/skill.maxPoints : null;
}
export function insufficientEvidence(skill) {
  const ratio=screeningRatio(skill);
  return skill.evidenceStatus !== "verified" || (ratio!==null ? ratio<1 : Number.isInteger(skill.rating)&&skill.rating<2);
}
export function questionFocus(skill) {
  const ratio=screeningRatio(skill);
  if(ratio===0||skill.evidenceStatus!=="verified")return "Gap assessment";
  if(ratio!==null&&ratio<0.5)return "Fundamentals";
  if(ratio!==null&&ratio<1)return "Depth assessment";
  return "Claim verification";
}
export function autoMapQuestions(questions,criteria) {
  const sources=new Map(criteria.filter(c=>c.sourceCriterionId!=null).map(c=>[c.sourceCriterionId,c.id]));
  return sources.size ? questions.map(q=>({...q,assessmentCriterionId:sources.get(q.criterionId)??null})) : questions;
}
export function enrichQuestion(question, skill, index) {
  const gap = question.kind === "gap";
  return {
    questionId: index + 1,
    criterionId: skill.id,
    kind: question.kind,
    question: question.question.trim(),
    relatedSkill: skill.name,
    skillCategory: skillCategory(skill.description),
    screeningMarks:skill.awarded??null,screeningMaximum:skill.maxPoints,
    focus:questionFocus(skill),
    reason: gap ? "Assess a job skill that is missing or insufficiently demonstrated in the CV." : "Verify the candidate's claimed knowledge or practical experience.",
    cvQuote: question.cvQuote || "",
    evidence: skill.evidenceStatus === "verified" ? (!gap&&question.cvQuote?question.cvQuote:skill.evidence) : "",
    contextQuote: gap ? question.cvQuote || "" : "",
    gap: gap ? (skill.evidenceStatus === "verified" ? "Limited practical evidence; verify depth during interview." : "No verified supporting CV evidence.") : "",
    assessmentCriterionId: question.assessmentCriterionId ?? null,
    maxPoints: null,
  };
}

// Equal integer split, including remainder in question order. Every fully mapped
// criterion exhausts its fixed vacancy-level budget; no zero-mark questions.
export function allocateQuestionMarks(questions, criteria) {
  const ids = new Set(criteria.map(c => c.id));
  if (questions.some(q => q.assessmentCriterionId != null && !ids.has(q.assessmentCriterionId))) {
    return {error:"A question is mapped to a criterion outside the current interview rubric."};
  }
  const result = questions.map(q => ({...q,maxPoints:null}));
  for (const c of criteria) {
    const assigned=result.filter(q=>q.assessmentCriterionId===c.id);
    if (assigned.length > c.maxPoints) return {error:`Too many questions for ${c.name}: each question needs at least one mark.`};
    assigned.forEach((q,index)=>{q.maxPoints=Math.floor(c.maxPoints/assigned.length)+(index<c.maxPoints%assigned.length?1:0);});
  }
  return {questions:result,valid:criteria.length>0 && result.length>0 && result.every(q=>q.maxPoints>0) && criteria.every(c=>result.some(q=>q.assessmentCriterionId===c.id))};
}

export function validQuestionMapping(pack, rubricId, criteria) {
  if (!pack || !rubricId || pack.assessment_rubric_id !== rubricId || !Array.isArray(pack.questions)) return false;
  if(autoMapQuestions(pack.questions,criteria).some((q,i)=>q.assessmentCriterionId!==pack.questions[i].assessmentCriterionId))return false;
  const result=allocateQuestionMarks(pack.questions,criteria);
  return !!result.valid && new Set(pack.questions.map(q=>q.questionId)).size===pack.questions.length &&
    pack.questions.every((q,i)=>Number.isInteger(q.questionId)&&q.maxPoints===result.questions[i].maxPoints);
}

const feedbackSchema=z.object({
  strengths:z.string().trim(), improvements:z.string().trim(), technical:z.string().trim(), overall:z.string().trim(),
  recommendation:z.enum(["yes","reservations","no"]).nullable(),
});
export const assessmentSchema=z.object({
  rubricId:z.number().int().positive(),
  questionRevision:z.number().int().positive(),
  draftRevision:z.number().int().nonnegative(),
  questionRatings:z.array(z.object({questionId:z.number().int().positive(),points:z.number().int().nonnegative().nullable(),notes:z.string().trim()})),
  criterionObservations:z.array(z.object({criterionId:z.number().int().positive(),notes:z.string().trim()})),
  feedback:feedbackSchema,
  omitSummary:z.boolean().optional().default(false),
  relevanceReview:z.object({digest:z.string().regex(/^[a-f0-9]{64}$/),reason:z.string().trim().min(1)}).optional(),
});

export const relevanceDismissalSchema=assessmentSchema.extend({relevanceDismissal:z.object({sourceId:z.string().min(1),digest:z.string().regex(/^[a-f0-9]{64}$/),reason:z.string().trim().min(1)})});

export function validateAssessment(body,pack,criteria,{complete=false}={}) {
  const byQuestion=new Map(pack.questions.map(q=>[q.questionId,q]));
  const ids=new Set(criteria.map(c=>c.id));
  if (new Set(body.questionRatings.map(q=>q.questionId)).size!==body.questionRatings.length ||
    body.questionRatings.length!==byQuestion.size ||
    body.questionRatings.some(q=>!byQuestion.has(q.questionId)||(q.points!==null&&(!Number.isInteger(q.points)||q.points<0||q.points>byQuestion.get(q.questionId).maxPoints))))
    return {error:"Enter each question mark within its allocated maximum."};
  if (new Set(body.criterionObservations.map(c=>c.criterionId)).size!==body.criterionObservations.length ||
    body.criterionObservations.length!==ids.size || body.criterionObservations.some(c=>!ids.has(c.criterionId)))
    return {error:"Use the current interview rubric criteria for observations."};
  if (complete && (body.questionRatings.some(q=>q.points===null || !q.notes.trim()) ||
      !body.feedback.recommendation || ["strengths","improvements","technical","overall"].some(key=>!body.feedback[key]?.trim())))
    return {error:"Complete every question mark and observation, and all overall feedback fields and recommendation. Zero is a valid mark."};
  const questionRatings=pack.questions.map(q=>body.questionRatings.find(r=>r.questionId===q.questionId));
  const criterionObservations=criteria.map(c=>body.criterionObservations.find(r=>r.criterionId===c.id));
  const ratings=criteria.map(c=>({criterionId:c.id,points:questionRatings.reduce((sum,r)=>sum+(byQuestion.get(r.questionId).assessmentCriterionId===c.id?(r.points??0):0),0)}));
  return {payload:{questionRatings,criterionObservations,feedback:body.feedback},ratings,
    total:ratings.reduce((sum,r)=>sum+r.points,0),maximum:criteria.reduce((sum,c)=>sum+c.maxPoints,0)};
}
function canonical(value) {
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}
export function assessmentDigest(payload,rubricId,questionRevision) {
  return createHash("sha256").update(JSON.stringify(canonical({rubricId,questionRevision,payload}))).digest("hex");
}
export const recommendationLabel = value => ({yes:"Recommend for Hire",reservations:"Recommend with Reservations",no:"Do Not Recommend",strong_yes:"Recommend for Hire",strong_no:"Do Not Recommend"})[value]||"Not recorded";
