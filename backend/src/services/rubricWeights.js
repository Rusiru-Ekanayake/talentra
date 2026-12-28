// Convert positive relative weights to whole-number points with an exact 100-point budget.
// Preserve the model's marks exactly if its valid whole-number weights already total 100.
export function allocateRubricPoints(weights) {
  if (!weights.length) return [];
  const cleaned = weights.map(w => Number.isFinite(Number(w)) && Number(w) > 0 ? Number(w) : 1);
  const largest = Math.max(...cleaned);
  const scaled = cleaned.map(w => w / largest);
  const sum = scaled.reduce((a,b) => a+b, 0);
  const quotas = scaled.map(w => 100*w/sum);
  // More than 100 proposals cannot all have positive integer marks. Keep all proposals
  // visible; HR must reduce the list to the published rubric's supported size.
  const minimum = cleaned.length <= 100 ? 1 : 0;
  const points = quotas.map(q => Math.max(minimum, Math.floor(q)));
  let remaining = 100 - points.reduce((a,b) => a+b,0);
  while (remaining !== 0) {
    let best = -1;
    for (let i=0;i<points.length;i++) {
      if (remaining < 0 && points[i] <= minimum) continue;
      if (best === -1 || (remaining > 0
        ? quotas[i]-points[i] > quotas[best]-points[best]
        : points[i]-quotas[i] > points[best]-quotas[best])) best = i;
    }
    points[best] += remaining > 0 ? 1 : -1;
    remaining += remaining > 0 ? -1 : 1;
  }
  return points;
}
