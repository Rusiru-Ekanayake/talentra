// Advisory hybrid check. Rules detect explicit phrases; Qwen can suggest
// contextual concerns. Neither is a finding of discrimination.
export const RELEVANCE_VERSION=6;
// Interview Review and Assessment use the same structured feedback fields.
export const FEEDBACK_FIELD_LABELS=Object.freeze({
  strengths:"Candidate strengths",
  improvements:"Areas for improvement",
  technical:"Technical observations",
  overall:"Overall interview feedback"
});
// Common personal-life details are advisory concerns, not job-skill evidence.
// Require an appearance judgement or personal ownership/lifestyle context;
// avoid matching technical labels such as ABS, PET scans or the cat command.
const physiqueRemarks=/\b(?:(?:good|better|best|nice|great|impressive|attractive|defined|toned|muscular|bad|worse|perfect|excellent)\s+(?:six[ -]?pack(?:\s+abs)?(?!\s+of\b)|physique|biceps|musculature)|six[ -]?pack\s+abs|(?:has|have|had)\s+(?:a\s+)?six[ -]?pack(?!\s+of\b))\b/gi;
const personalLifeRemarks=/\b(?:(?:(?:owns?|owned|has|have|had|keeps?|likes?|loves?)\s+(?:(?:a|an|two|three|four|five|several|many|\d+)\s+)?|(?:their|his|her|candidate['’]s)\s+|(?:cute|nice|adorable)\s+)(?:pets?|dogs?|cats?|pupp(?:y|ies)|kittens?|parrots?|hamsters?)(?![\s-]+(?:command|commands|scan|scans|scanner|project|projects|cable|cables|food|care|clinic|shelter|training|grooming|handling|breeding|behaviou?r|health|management|software|application|database|system|program|service|business)\b)|pet ownership|pet owners?|(?:his|her|their|candidate['’]s) (?:personal hobbies|hobbies|personal interests|personal possessions)|(?:owns?|drives?) (?:a[n]? )?(?:luxury|sports|expensive) car)\b/gi;
const rules=[
  {code:"appearance",reason:"Physical appearance or personal grooming may not relate to the approved job competencies.",
   expression:/\b(?:(?:good|better|best|bad|worse|worst|nice|nicer|nicest|pretty|prettier|prettiest|beautiful|ugly|uglier|ugliest|attractive|unattractive|cute|cuter|cutest|handsome|good[- ]looking)\s+(?:face(?![\s-]+(?:recognition|detection|verification|identification|matching|tracking|authentication|analysis|classification|alignment|to[\s-]+face)\b)|appearance|body(?!\s+of\b)|figure)|(?:good|bad|nice)[- ]looking\s+(?:candidate|person|man|woman)|(?:face|skin|complexion)\s+look(?:s|ed)?\s+(?:good|better|best|bad|worse|worst|nice|nicer|nicest|pretty|prettier|prettiest|beautiful|ugly|uglier|ugliest|attractive|unattractive)|good looks|physical appearance|skin[ -]?care|skin (?:colou?r|tone|complexion)|body shape|looks (?:attractive|beautiful|handsome|pretty|ugly)|facial attractiveness)\b/gi},
  {code:"appearance",reason:"Physical appearance or physique may not relate to the approved job competencies.",
   expression:physiqueRemarks},
  {code:"personal_life",reason:"Personal lifestyle, possessions or pet ownership may not relate to the approved job competencies.",
   expression:personalLifeRemarks},
  // Explicit standalone appearance judgements are not mere topic labels.
  {code:"appearance",reason:"Physical appearance or personal grooming may not relate to the approved job competencies.",
   expression:/^(?:ugly|handsome|pretty|beautiful|attractive|unattractive|cute|sexy)[.!?]?$/gi},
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
// A bare topic label does not assert a personal judgement. This is not a
// technical-word whitelist: identifiers, acronyms and compound skill labels
// all receive the same treatment. Explicit phrase rules still apply.
export const isStandaloneTopic=text=>typeof text==="string"&&/^[\p{L}\p{N}][\p{L}\p{N}._+#/-]*[.!?]?$/u.test(text.trim().normalize("NFC"));
// Contextual flags need recognizable personal evidence, not merely an AI
// category. These are personal concepts, NOT a whitelist of technical skills.
// The model still decides context (e.g. "would look good representing the
// company"), but cannot turn networking or a capability rating into a concern.
const personalEvidence=/\b(?:face(?![\s-]+(?:recognition|detection|verification|identification|matching|tracking|authentication|analysis|classification|alignment|to[\s-]+face)\b)|look(?:s|ed|ing)?\s+(?:good|better|bad|nice|attractive|beautiful|handsome|pretty|ugly|cute|presentable|professional)|appearance|attractiveness|attractive|unattractive|handsome|pretty|beautiful|ugly|cute|sexy|photogenic|good[- ]looking|complexion|skin[ -]?(?:care|colou?r|tone|complexion)|grooming|body shape|(?:candidate(?:['’]s)?|their|his|her) (?:weight|height|hair)|overweight|underweight|physical features?|(?:candidate(?:['’]s)?|person(?:['’]s)?|their|his|her) age|ageism|too (?:old|young)|(?:older|younger) (?:candidate|person|people|worker|man|woman)|gender|sex(?:ual)?|race(?![\s-]+conditions?\b)|racial|ethnic(?:ity)?|religio(?:n|us)|faith|nationality|citizenship|accent|marital|married|single parent|family status|(?:his|her|their|has|have) (?:children|family)|pregnan(?:t|cy)|disabilit(?:y|ies)|(?:disabled|handicapped) (?:person|candidate|people)|sexual orientation|stereotyp(?:e|es|ical)|(?:men|women|girls|boys|males?|females?)|emotional|temperament|personality|personally|personal (?:life|background|trait|characteristic|preference)|social class|wealth|neighbou?rhood|clothing|dress|smile|presentable)\b/i;
export const hasPersonalEvidence=text=>typeof text==="string"&&(personalEvidence.test(text)||text.search(physiqueRemarks)!==-1||text.search(personalLifeRemarks)!==-1);
const canBeContextualConcern=text=>!isStandaloneTopic(text)&&hasPersonalEvidence(text);
const contextualStatuses=new Set(["not_run","checked","partial","unavailable","no_sources"]);

// Model output is untrusted. Accept only categories and IDs from the actual
// anonymised observations sent to Qwen. Keep valid flags even on partial output.
export function verifyContextualConcerns(output,sources){
  const allowed=new Map(sources.map(s=>[s.id,s]));
  if(!Array.isArray(output))return {status:"unavailable",concerns:[]};
  const concerns=[];
  const seen=new Set();
  let invalid=false;
  for(const item of output){
    if(!allowed.has(item?.sourceId)){invalid=true;continue;}
    const source=allowed.get(item.sourceId);
    if(source.humanReviewedRelevant||!canBeContextualConcern(source.text))continue;
    // No new concern is created from an invalid category or invented quote.
    // The exact evidence must identify personal content in the original note.
    const category=item.category;
    const evidenceQuote=typeof item.evidenceQuote==="string"?item.evidenceQuote.trim():"";
    if(!hasCategory(category)||category==="uncategorised"||!evidenceQuote||!source.text.includes(evidenceQuote)||!hasPersonalEvidence(evidenceQuote)){
      invalid=true;continue;
    }
    const key=item.sourceId+":"+category;
    if(!seen.has(key)){seen.add(key);concerns.push({sourceId:item.sourceId,category,evidenceQuote});}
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
const sameObservation=(a,b)=>fieldOf(a)===fieldOf(b)&&a.originalNote===b.originalNote;
export const mayMarkRelevant=flag=>!!flag&&!flag.pendingSplit&&flag.matches?.length>0&&flag.matches.every(m=>m.method==="ai");
export function dismissContextualConcern(review,sourceId,reason,actorId,reviewedAt=new Date().toISOString()){
  const flag=review?.flags?.find(f=>f.sourceId===sourceId);
  if(!mayMarkRelevant(flag)||!reason?.trim())return null;
  const dismissal={...flag,reason:reason.trim(),actorId,reviewedAt};
  return {...review,flags:review.flags.filter(f=>!sameObservation(f,flag)||!mayMarkRelevant(f)),
    dismissals:[...(review.dismissals||[]).filter(f=>!sameObservation(f,flag)),dismissal]};
}
export function isHumanReviewedRelevant(sourceId,review){
  return (review?.dismissals||[]).some(f=>f.sourceId===sourceId)&&!sourceIsFlagged(sourceId,review?.flags||[]);
}
const aiCategories=flags=>new Set(flags.flatMap(f=>(f.matches||[]).filter(m=>m.method==="ai"&&hasCategory(m.category)).map(m=>m.category)));
const aiMatch=(category,evidenceQuote)=>({code:"ai_"+category,category,reason:AI_CONCERN_REASONS[category],phrases:evidenceQuote?[evidenceQuote]:[],method:"ai"});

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
  const prior=[5,RELEVANCE_VERSION].includes(previous?.version)?previous:null;
  const previousFlags=[3,4,5,RELEVANCE_VERSION].includes(previous?.version)?previous.flags||[]:[];
  const dismissals=[];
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
      const earlierDismissal=prior?.dismissals?.find(f=>sameObservation(f,{fieldSourceId,originalNote:text}));
      if(earlierDismissal&&!matches.length){
        dismissals.push({...earlierDismissal,sourceId,fieldSourceId,label});
        continue;
      }
      // Revalidate stored flags as well as new responses. Older AI-only flags
      // on notes with no personal evidence are retired, not kept forever.
      // Explicit rule matches and previous human review remain separate.
      if(canBeContextualConcern(text)){
        const contextual=new Map();
        for(const old of previousFlags.filter(f=>!f.pendingSplit&&fieldOf(f)===fieldSourceId&&f.originalNote===text)){
          for(const m of old.matches||[]){
            if(m.method==="ai"&&hasCategory(m.category)&&m.category!=="uncategorised")
              contextual.set(m.category,m.phrases?.[0]||"");
          }
        }
        for(const concern of check?.concerns||[]){
          if(textById.get(concern.sourceId)===text&&hasCategory(concern.category)&&concern.category!=="uncategorised"&&
             typeof concern.evidenceQuote==="string"&&concern.evidenceQuote&&text.includes(concern.evidenceQuote)&&hasPersonalEvidence(concern.evidenceQuote))
            contextual.set(concern.category,concern.evidenceQuote);
        }
        for(const [category,quote] of [...contextual].sort(([a],[b])=>a.localeCompare(b)))matches.push(aiMatch(category,quote));
      }
      if(matches.length)fieldFlags.push({sourceId,fieldSourceId,label,originalNote:text,matches});
    }
    if(parts.length>1&&hasPersonalEvidence(note)){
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
  for(const [key,label] of Object.entries(FEEDBACK_FIELD_LABELS))inspect("feedback-"+key,label,payload?.feedback?.[key]);
  const priorStatus=prior?.version===RELEVANCE_VERSION&&prior?.digest===digest&&contextualStatuses.has(prior.contextualStatus)?prior.contextualStatus:"not_run";
  const contextualStatus=contextualStatuses.has(check?.status)?check.status:priorStatus;
  return {version:RELEVANCE_VERSION,digest,flags,contextualStatus,...(dismissals.length?{dismissals}:{})};
}

// A pre-existing draft summary may contain now-flagged feedback. Never silently
// present it as current; require regeneration or explicit omission.
export function summaryNeedsRelevanceRefresh(summary,review){
  if(!summary)return false;
  // Older drafts also need regeneration when the summary layout changes.
  // Do not change the relevance version or invalidate existing human reviews
  // for a presentation-only change. Submitted historical records stay intact.
  if(summary.relevanceVersion!==RELEVANCE_VERSION||summary.relevanceReviewChanged)return true;
  const headings=Object.values(FEEDBACK_FIELD_LABELS);
  if(!Array.isArray(summary.sections)||summary.sections.length!==headings.length||
    summary.sections.some((section,index)=>section?.heading!==headings[index]||!Array.isArray(section.items)))return true;
  return summary.sections.some(section=>section.items.some(item=>sourceIsFlagged(item?.sourceId,review?.flags||[])));
}

// Retain the exact original flagged observations in the restricted audit trail
// even if the interviewer subsequently corrects or removes them.
export async function auditRelevanceChanges(client,interviewId,actorId,previous,current){
  const old=previous?.flags||[];
  const comparable=flags=>JSON.stringify(flags.map(f=>[f.sourceId,f.originalNote,!!f.pendingSplit,f.matches.map(m=>[m.code,m.phrases])]));
  if(comparable(old)===comparable(current.flags))return;
  if(!old.length&&!current.flags.length)return;
  await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
    [actorId,"interview.feedback_relevance_checked","interview",String(interviewId),{version:current.version,previousFlags:old,flags:current.flags,digest:current.digest,contextualStatus:current.contextualStatus,...(previous&&previous.version!==current.version?{previousVersion:previous.version,changeReason:"Revalidated flags under updated evidence rules."}:{})}]);
}
