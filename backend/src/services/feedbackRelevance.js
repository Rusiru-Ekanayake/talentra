// Advisory hybrid check. Rules detect explicit phrases; Qwen can suggest
// contextual concerns. Neither is a finding of discrimination.
export const RELEVANCE_VERSION=4;
const rules=[
  {code:"appearance",reason:"Physical appearance or personal grooming may not relate to the approved job competencies.",
   expression:/\b(?:(?:good|bad|nice|pretty|beautiful|ugly|attractive|unattractive|cute|handsome|good[- ]looking)\s+(?:face(?![\s-]+(?:recognition|detection|verification|identification|matching|tracking|authentication|analysis|classification|alignment|to[\s-]+face)\b)|appearance|body(?!\s+of\b)|figure)|(?:good|bad|nice)[- ]looking\s+(?:candidate|person|man|woman)|(?:face|skin|complexion)\s+look(?:s|ed)?\s+(?:good|bad|nice|pretty|beautiful|ugly|attractive|unattractive)|good looks|physical appearance|skin[ -]?care|skin (?:colou?r|tone|complexion)|body shape|looks (?:attractive|beautiful|handsome|pretty|ugly)|facial attractiveness)\b/gi},
  {code:"personal_characteristic",reason:"A personal characteristic may be unrelated to job performance; review the actual competency and context.",
   expression:/\b(?:too (?:old|young)|candidate(?:['’]s)? age|marital status|(?:ethnic|racial) background|race or ethnicity|religious beliefs?|(?:his|her|their|candidate['’]s) religion|pregnan(?:t|cy)|family status|sexual orientation|gender identity|(?:his|her|their|candidate['’]s) gender)\b/gi}
];

// Controlled explanations: Qwen selects a category and a real observation ID,
// never invents new evidence or a description of a candidate's characteristics.
export const AI_CONCERN_REASONS=Object.freeze({
  appearance:"Potential appearance-based judgment unrelated to job competencies.",
  personal_characteristic:"Potentially unrelated personal characteristic.",
  stereotype:"Potential stereotype or unsupported generalisation.",
  unsupported_assumption:"Potential unsupported personal assumption.",
  unrelated_personal_comment:"Potentially unrelated personal remark.",
  uncategorised:"AI flagged this observation without a recognised category. Review manually."
});
const hasCategory=category=>typeof category==="string"&&Object.hasOwn(AI_CONCERN_REASONS,category);
const contextualStatuses=new Set(["not_run","checked","partial","unavailable","no_sources"]);

// Model output is untrusted. Accept only categories and IDs from the actual
// anonymised observations sent to Qwen. Keep valid flags even on partial output.
export function verifyContextualConcerns(output,sources){
  const allowed=new Set(sources.map(s=>s.id));
  if(!Array.isArray(output))return {status:"unavailable",concerns:[]};
  const concerns=[];
  const seen=new Set();
  let invalid=false;
  for(const item of output){
    if(!allowed.has(item?.sourceId)){invalid=true;continue;}
    // A valid source ID explicitly flagged by Qwen is still a potential
    // concern even if its category is malformed. Exclude it conservatively.
    const category=hasCategory(item.category)?item.category:"uncategorised";
    if(category==="uncategorised")invalid=true;
    const key=item.sourceId+":"+category;
    if(!seen.has(key)){seen.add(key);concerns.push({sourceId:item.sourceId,category});}
  }
  return {status:invalid?"partial":"checked",concerns};
}

// Separate independently written observations while preserving exact text.
// Keep dependent clauses together; an ambiguous mixed statement is reviewed
// as a whole instead of guessing which words the interviewer intended.
export function splitFeedbackObservation(fieldSourceId,note){
  if(typeof note!=="string"||!note.trim())return [];
  const parts=[];
  let start=0;
  const boundaries=/\r\n?|\n|;|(?<=\p{L}),\s*(?=\p{L})|(?<=[.!?])\s+(?=\p{L})/gu;
  const dependent=/^(?:and|or|but|because|since|as|which|that|although|though|despite|except|however|if|when|where|with|without|so|then|therefore|yet|rather|instead|due to|even)\b/i;
  for(const match of note.matchAll(boundaries)){
    const next=note.slice(match.index+match[0].length).trimStart();
    if(!next||dependent.test(next))continue;
    const part=note.slice(start,match.index).trim();
    if(part)parts.push(part);
    start=match.index+match[0].length;
  }
  const last=note.slice(start).trim();
  if(last)parts.push(last);
  return parts.map((text,index)=>({sourceId:parts.length===1?fieldSourceId:`${fieldSourceId}:${index+1}`,fieldSourceId,text}));
}
const fieldOf=flag=>flag.fieldSourceId||flag.sourceId.split(":")[0];
const aiCategories=flags=>new Set(flags.flatMap(f=>(f.matches||[]).filter(m=>m.method==="ai"&&hasCategory(m.category)).map(m=>m.category)));
const aiMatch=category=>({code:"ai_"+category,category,reason:AI_CONCERN_REASONS[category],phrases:[],method:"ai"});

// A legacy whole-field AI concern must not disappear just because a new version
// can split the note. Recheck the fragments; retain the old hold if a completed
// check cannot localise it. Original whole-field flags remain in the audit log.
export function sourceIsFlagged(sourceId,flags,{includePending=true}={}){
  if(typeof sourceId!=="string")return false;
  return flags.some(f=>f.pendingSplit
    ?includePending&&(sourceId===f.sourceId||sourceId.startsWith(f.sourceId+":"))
    :f.sourceId===sourceId);
}

// previous is trusted persisted server metadata, never a client-supplied flag.
// Carry a contextual flag by field and exact fragment even if its position
// changes, so editing an unrelated line or mark cannot erase the concern.
export function feedbackRelevance(payload,digest=null,previous=null,check=null){
  const flags=[];
  const prior=previous?.version===RELEVANCE_VERSION?previous:null;
  const previousFlags=[3,RELEVANCE_VERSION].includes(previous?.version)?previous.flags||[]:[];
  const inspect=(fieldSourceId,label,note)=>{
    const parts=splitFeedbackObservation(fieldSourceId,note);
    if(!parts.length)return;
    const fieldFlags=[];
    const textById=new Map(parts.map(part=>[part.sourceId,part.text]));
    for(const part of parts){
      const {sourceId,text}=part;
      const matches=rules.flatMap(rule=>{
        const phrases=[...new Set([...text.matchAll(rule.expression)].map(m=>m[0]))];
        return phrases.length?[{code:rule.code,reason:rule.reason,phrases,method:"rule"}]:[];
      });
      const categories=aiCategories(previousFlags.filter(f=>!f.pendingSplit&&fieldOf(f)===fieldSourceId&&f.originalNote===text));
      for(const concern of check?.concerns||[]){
        if(textById.get(concern.sourceId)===text&&hasCategory(concern.category))categories.add(concern.category);
      }
      for(const category of [...categories].sort())matches.push(aiMatch(category));
      if(matches.length)fieldFlags.push({sourceId,fieldSourceId,label,originalNote:text,matches});
    }
    if(parts.length>1){
      const oldWhole=previousFlags.filter(f=>fieldOf(f)===fieldSourceId&&f.originalNote===note&&(f.pendingSplit||previous?.version===3));
      const oldCategories=aiCategories(oldWhole);
      const localised=fieldFlags.length===parts.length||(check?.status==="checked"&&fieldFlags.length>0);
      if(oldCategories.size&&!localised)fieldFlags.push({
        sourceId:fieldSourceId,fieldSourceId,label,originalNote:note,matches:[...oldCategories].sort().map(aiMatch),pendingSplit:true
      });
    }
    flags.push(...fieldFlags);
  };
  for(const r of payload?.questionRatings||[])inspect("question-"+r.questionId,`Question ${r.questionId} observation`,r.notes);
  for(const r of payload?.criterionObservations||[])inspect("criterion-"+r.criterionId,`Criterion ${r.criterionId} observation`,r.notes);
  for(const [key,label] of Object.entries({strengths:"Candidate strengths",improvements:"Areas for improvement",technical:"Technical observations",overall:"Overall interview feedback"}))inspect("feedback-"+key,label,payload?.feedback?.[key]);
  const priorStatus=prior?.digest===digest&&contextualStatuses.has(prior.contextualStatus)?prior.contextualStatus:"not_run";
  const contextualStatus=contextualStatuses.has(check?.status)?check.status:priorStatus;
  return {version:RELEVANCE_VERSION,digest,flags,contextualStatus};
}

// A pre-existing draft summary may contain now-flagged feedback. Never silently
// present it as current; require regeneration or explicit omission.
export function summaryNeedsRelevanceRefresh(summary,review){
  if(!summary)return false;
  // Older draft summaries predate contextual checking; require regeneration or
  // explicit omission. Already-submitted historical records stay unchanged.
  if(summary.relevanceVersion!==RELEVANCE_VERSION)return true;
  return summary.sections?.some(section=>section.items?.some(item=>sourceIsFlagged(item.sourceId,review?.flags||[])))===true;
}

// Retain the exact original flagged observations in the restricted audit trail
// even if the interviewer subsequently corrects or removes them.
export async function auditRelevanceChanges(client,interviewId,actorId,previous,current){
  const old=previous?.flags||[];
  const comparable=flags=>JSON.stringify(flags.map(f=>[f.sourceId,f.originalNote,!!f.pendingSplit,f.matches.map(m=>[m.code,m.phrases])]));
  if(comparable(old)===comparable(current.flags))return;
  if(!old.length&&!current.flags.length)return;
  await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
    [actorId,"interview.feedback_relevance_checked","interview",String(interviewId),{version:current.version,previousFlags:old,flags:current.flags,digest:current.digest,contextualStatus:current.contextualStatus}]);
}
