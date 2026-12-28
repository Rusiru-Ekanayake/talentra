// One question pack per interview. Each question is grounded in the assigned rubric
// and verified evidence, or probes a gap without treating missing CV evidence as incapability.
import { z } from "zod";
export const questionSchema=z.object({
  criterionId:z.coerce.number().int().positive(),
  kind:z.enum(["gap","claim","experience"]),
  question:z.string().trim().min(1),
});
export const candidateQuestionsSchema=z.object({questions:z.array(questionSchema).min(1)});
export const candidateQuestionsJson={
  type:"object",properties:{questions:{type:"array",items:{type:"object",properties:{
    criterionId:{type:"integer"},kind:{type:"string",enum:["gap","claim","experience"]},question:{type:"string"}
  },required:["criterionId","kind","question"]}}},required:["questions"]
};
export function fallbackCandidateQuestions(criteria){
  const packs=criteria.map(c=>({
    criterionId:c.id,kind:c.evidenceStatus==="verified"?"claim":"gap",
    question:c.evidenceStatus==="verified"
      ? `Your CV includes evidence relating to ${c.name}. Explain the concept and how you used it in practice.`
      : `What is your understanding of ${c.name}, and how would you apply it to a realistic task in this role?`
  }));
  const verified=criteria.find(c=>c.evidenceStatus==="verified");
  if(verified)packs.push({criterionId:verified.id,kind:"experience",
    question:`Discuss a project or task where you used ${verified.name}. What was your contribution, and how did you check the outcome?`});
  return packs;
}
export function validateCandidateQuestions(questions,criteria){
  const byId=new Map(criteria.map(c=>[c.id,c]));
  return questions.every(q=>q.question.trim() && byId.has(q.criterionId)&&
    (q.kind==="gap" ? byId.get(q.criterionId).evidenceStatus!=="verified" : byId.get(q.criterionId).evidenceStatus==="verified")) &&
    criteria.every(c=>questions.some(q=>q.criterionId===c.id&&q.kind===(c.evidenceStatus==="verified"?"claim":"gap"))) &&
    (!criteria.some(c=>c.evidenceStatus==="verified") || questions.some(q=>q.kind==="experience")) &&
    new Set(questions.map(q=>q.question.toLowerCase())).size===questions.length;
}
