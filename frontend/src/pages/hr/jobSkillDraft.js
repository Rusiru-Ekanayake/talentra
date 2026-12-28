// An old unsubmitted placeholder rubric is not a real job-specific rubric.
export function isStarterRubric(rubric) {
  return !!rubric && !rubric.isPublishedToAi && rubric.version === "v1.0" &&
    rubric.criteria?.length === 2 &&
    rubric.criteria.some(c => c.name === "Core Role Competencies" && c.maxPoints === 50) &&
    rubric.criteria.some(c => c.name === "Problem Solving & Communication" && c.maxPoints === 50);
}

export function skillCategory(description = "") {
  return /^(desirable|nice.to.have|preferred)\b/i.test(description) ? "Nice-to-have" : "Must-have";
}

// Rebalance manual edits proportionally without changing their order or categories.
export function rebalanceCriteria(criteria) {
  if (!criteria.length) return [];
  const weights = criteria.map(c => Number.isFinite(Number(c.maxPoints)) && Number(c.maxPoints) > 0 ? Number(c.maxPoints) : 1);
  const max = Math.max(...weights);
  const scaled = weights.map(w => w/max);
  const sum = scaled.reduce((a,b) => a+b,0);
  const quotas = scaled.map(w => 100*w/sum);
  const minimum = criteria.length <= 100 ? 1 : 0;
  const points = quotas.map(q => Math.max(minimum,Math.floor(q)));
  let remaining = 100-points.reduce((a,b) => a+b,0);
  while (remaining !== 0) {
    let best = -1;
    for(let i=0;i<points.length;i++){
      if(remaining<0&&points[i]<=minimum)continue;
      if(best===-1||(remaining>0?quotas[i]-points[i]>quotas[best]-points[best]:points[i]-quotas[i]>points[best]-quotas[best]))best=i;
    }
    points[best]+=remaining>0?1:-1;
    remaining+=remaining>0?-1:1;
  }
  return criteria.map((c,i)=>({...c,maxPoints:points[i]}));
}

export function suggestedCriteria(result, now = Date.now()) {
  const seen = new Set();
  const items = Array.isArray(result.criteria) ? result.criteria : [
    ...result.essential.map(name => ({name, description: "Must-have", maxPoints: 2})),
    ...result.desirable.map(name => ({name, description: "Nice-to-have", maxPoints: 1})),
  ];
  return rebalanceCriteria(items.filter(c => {
    const key = c.name.toLowerCase().trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((c,i) => ({...c, id:now+i})));
}
