// The vacancy defines the relevant competencies; the actual screened CV defines
// which claims to verify and which skills need assessment.
import { z } from "zod";
import { autoMapQuestions, insufficientEvidence,questionFocus,screeningRatio } from "./interviewAssessment.js";
export const questionSchema=z.object({
  criterionId:z.coerce.number().int().positive(),
  kind:z.enum(["gap","claim","experience"]),
  question:z.string().trim().min(1),
  cvQuote:z.string().trim().optional(),
  assessmentCriterionId:z.number().int().positive().nullable().optional(),
});
export const candidateQuestionsSchema=z.object({questions:z.array(questionSchema).min(1),expectedRevision:z.number().int().nonnegative().optional(),expectedRubricId:z.number().int().positive().nullable().optional(),expectedScreeningId:z.number().int().positive().optional()});
export const questionApprovalSchema=candidateQuestionsSchema.extend({expectedRevision:z.number().int().nonnegative(),expectedRubricId:z.number().int().positive().nullable(),expectedScreeningId:z.number().int().positive()});
export const candidateQuestionsJson={
  type:"object",properties:{questions:{type:"array",items:{type:"object",properties:{
    criterionId:{type:"integer"},kind:{type:"string",enum:["gap","claim","experience"]},question:{type:"string"},
    cvQuote:{type:"string"},assessmentCriterionId:{type:["integer","null"]}
  },required:["criterionId","kind","question"]}}},required:["questions"]
};
const normalise=text=>String(text||"").normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
export const isCvExcerpt=(quote,source)=>!!normalise(quote)&&normalise(source).includes(normalise(quote));
export const isQuestionKindAllowed=(q,skill)=>!!skill&&(q.kind==="gap"?insufficientEvidence(skill):skill.evidenceStatus==="verified"&&screeningRatio(skill)!==0);

// Only exact excerpts count as grounding. A gap may optionally reference an
// adjacent CV activity, but that is contextual evidence, not proof of the gap skill.
// Claims must point to the screening-verified evidence for their own criterion.
export function groundQuestion(q,skill,cvText,{model=false}={}){
  if(!isQuestionKindAllowed(q,skill)||!q.question.trim())return null;
  let quote=(q.cvQuote||"").trim();
  if(q.kind!=="gap"){
    if(!quote&&!model)quote=skill.evidence||"";
    if(!isCvExcerpt(quote,skill.evidence)||!isCvExcerpt(quote,cvText))return null;
  }else if(quote&&!isCvExcerpt(quote,cvText))return null;
  return {...q,cvQuote:quote};
}

export function fallbackCandidateQuestions(criteria){
  const packs=criteria.map(c=>({
    criterionId:c.id,kind:c.evidenceStatus==="verified"?"claim":"gap",cvQuote:c.evidenceStatus==="verified"?c.evidence||"":"",
    question:c.evidenceStatus==="verified"
      ? `Your CV states “${c.evidence||c.name}”. Explain your own contribution, the approach you chose, and how you checked the result.`
      : `No verified CV evidence was found for ${c.name}. Walk through a realistic task using this skill and explain how you would verify the outcome.`
  }));
  const verified=criteria.find(c=>c.evidenceStatus==="verified");
  if(verified)packs.push({criterionId:verified.id,kind:"experience",cvQuote:verified.evidence||"",
    question:`Regarding “${verified.evidence||verified.name}”, describe a challenge you encountered, your reasoning and what you learned.`});
  for (const c of criteria.filter(c=>c.evidenceStatus==="verified"&&insufficientEvidence(c))) packs.push({criterionId:c.id,kind:"gap",cvQuote:"",
    question:`Your CV mentions ${c.name} but provides limited practical evidence. How would you approach a realistic task and test your solution?`});
  return packs;
}
// A safe per-skill fallback follows the screening result without pretending
// CV marks demonstrate actual interview competence.
function fallbackForSkill(c){
  const focus=questionFocus(c);
  const claim=c.evidenceStatus==="verified"&&screeningRatio(c)!==0;
  if(claim)return {criterionId:c.id,kind:"claim",cvQuote:c.evidence,
    question:focus==="Claim verification"
      ? `Regarding “${c.evidence}”, explain your individual contribution, the decisions you made and how you verified the outcome.`
      : `Regarding “${c.evidence}”, explain the fundamentals of ${c.name} and demonstrate how you applied them to the recorded task.`};
  return {criterionId:c.id,kind:"gap",cvQuote:"",
    question:`How would you apply ${c.name} to a realistic task in this vacancy? Walk through your reasoning and how you would check the result.`};
}
const category=q=>q.kind==="gap"?"gap":"claim";
export function validateCandidateQuestions(questions,criteria){
  const byId=new Map(criteria.map(c=>[c.id,c]));
  return questions.length>0&&questions.every(q=>q.question.trim()&&isQuestionKindAllowed(q,byId.get(q.criterionId))) &&
    (!criteria.some(c=>isQuestionKindAllowed({kind:"claim"},c)) || questions.some(q=>category(q)==="claim")) &&
    (!criteria.some(insufficientEvidence) || questions.some(q=>category(q)==="gap")) &&
    new Set(questions.map(q=>normalise(q.question).toLowerCase())).size===questions.length;
}

// The model does not decide shared rubric mapping or marks. Supply explicit
// allowed kinds and IDs for each requested skill so Qwen need not infer them.
export function questionTargets(criteria,interviewCriteria=[]){
  const sharedBySkill=new Map(interviewCriteria.filter(c=>c.sourceCriterionId!=null).map(c=>[c.sourceCriterionId,c]));
  return criteria.map(c=>({...c,criterionId:c.id,focus:questionFocus(c),allowedKinds:["gap","claim","experience"].filter(kind=>isQuestionKindAllowed({kind},c)),availableMarks:sharedBySkill.get(c.id)?.maxPoints??c.maxPoints}));
}
export function questionOutputSchema(targets,shared){
  const schema=structuredClone(candidateQuestionsJson);
  const props=schema.properties.questions.items.properties;
  props.criterionId.enum=targets.map(c=>c.id);
  props.kind.enum=[...new Set(targets.flatMap(c=>c.allowedKinds))];
  if(shared)delete props.assessmentCriterionId;
  return schema;
}

// Parse model output independently from the stricter human approval schema.
// A missing/irrelevant mapping value must not invalidate a good question.
export function parseModelQuestions(raw,{shared=false,allowedIds=null,allowedKindsById=null,sanitise=value=>value}={}){
  const questions=[],exclusions={};
  const exclude=reason=>{exclusions[reason]=(exclusions[reason]||0)+1;};
  for(const item of raw){
    if(!item||typeof item!=="object"||Array.isArray(item)){exclude("invalid_format");continue;}
    const id=item.criterionId;
    if(!(typeof id==="number"||typeof id==="string"&&/^\d+$/.test(id.trim()))){exclude("invalid_format");continue;}
    const mapping=Number(item.assessmentCriterionId);
    const parsed=questionSchema.safeParse({...item,kind:typeof item.kind==="string"?item.kind.trim().toLowerCase():item.kind,cvQuote:item.cvQuote??"",assessmentCriterionId:shared?null:Number.isInteger(mapping)&&mapping>0?mapping:null});
    if(!parsed.success){exclude("invalid_format");continue;}
    const q=parsed.data;
    if(allowedIds&&!allowedIds.has(q.criterionId)||allowedKindsById&&!allowedKindsById.get(q.criterionId)?.includes(q.kind)){exclude("outside_retry_scope");continue;}
    questions.push({...q,question:sanitise(q.question),cvQuote:sanitise(q.cvQuote||"")});
  }
  return {questions,exclusions};
}
export const combineExclusions=(...groups)=>groups.reduce((combined,group)=>{
  for(const [reason,count] of Object.entries(group||{}))combined[reason]=(combined[reason]||0)+count;
  return combined;
},{});
export const exclusionTotal=exclusions=>Object.values(exclusions).reduce((sum,count)=>sum+count,0);

// Keep every grounded model question; return missing goals separately so the
// caller can retry just those goals BEFORE introducing any template questions.
export function prepareGeneratedQuestions(questions,criteria,cvText,interviewCriteria=[],{fillMissing=true}={}){
  const byId=new Map(criteria.map(c=>[c.id,c]));
  const rubricIds=new Set(interviewCriteria.map(c=>c.id));
  const shared=interviewCriteria.some(c=>c.sourceCriterionId!=null);
  const sharedBySkill=new Map(interviewCriteria.map(c=>[c.sourceCriterionId,c]));
  const counts=new Map(),used=new Set(),visibleUsed=new Set(),result=[],exclusions={};
  const exclude=reason=>{exclusions[reason]=(exclusions[reason]||0)+1;};
  for(const q of questions){
    const skill=byId.get(q.criterionId);
    if(!skill){exclude("unknown_skill");continue;}
    if(!q.question.trim()){exclude("empty_question");continue;}
    if(!isQuestionKindAllowed(q,skill)){exclude("invalid_category");continue;}
    const grounded=groundQuestion(q,skill,cvText,{model:true});
    if(!grounded){exclude("invalid_evidence");continue;}
    const key=normalise(q.question);
    const target=sharedBySkill.get(q.criterionId);
    if(shared&&!target){exclude("missing_rubric_criterion");continue;}
    const question=grounded.cvQuote&&!isCvExcerpt(grounded.cvQuote,grounded.question)
      ? `Regarding the CV statement “${grounded.cvQuote}”: ${grounded.question}`
      : grounded.question;
    if(used.has(key)||visibleUsed.has(normalise(question))){exclude("duplicate");continue;}
    // The only count bound comes from the actual integer marks, not an
    // arbitrary total question quota.
    if(shared&&(counts.get(q.criterionId)||0)>=target.maxPoints){exclude("mark_budget");continue;}
    counts.set(q.criterionId,(counts.get(q.criterionId)||0)+1);
    used.add(key);visibleUsed.add(normalise(question));
    result.push({...grounded,question,assessmentCriterionId:shared?target.id:rubricIds.has(q.assessmentCriterionId)?q.assessmentCriterionId:null});
  }
  const modelCount=result.length;
  let missingSkills,missingKinds=[];
  if(shared){
    missingSkills=criteria.filter(c=>sharedBySkill.has(c.id)&&!counts.has(c.id));
    if(fillMissing)for(const skill of missingSkills){
      const grounded=groundQuestion(fallbackForSkill(skill),skill,cvText);
      if(grounded)result.push(grounded);
    }
  }else{
    // Legacy in-progress assessment packs retain their earlier category-based
    // preparation and mapping rules rather than changing assessment history.
    missingKinds=["claim","gap"].filter(kind=>criteria.some(c=>isQuestionKindAllowed({kind},c))&&!result.some(q=>category(q)===kind));
    missingSkills=criteria.filter(c=>missingKinds.some(kind=>isQuestionKindAllowed({kind},c)));
    if(fillMissing)for(const q of fallbackCandidateQuestions(criteria)){
      if(modelCount>0&&!missingKinds.includes(category(q)))continue;
      const grounded=groundQuestion(q,byId.get(q.criterionId),cvText);
      if(grounded)result.push({...grounded,assessmentCriterionId:null});
    }
  }
  return {questions:shared?autoMapQuestions(result,interviewCriteria):result,modelCount,discarded:exclusionTotal(exclusions),exclusions,missingSkillIds:missingSkills.map(c=>c.id),missingKinds};
}
