export async function runScreeningBatch(applications, screen) {
  const results = [], failures = [];
  for (const application of applications) {
    try { results.push(await screen(application)); }
    catch (err) { failures.push({candidateCode:application.candidate_code,error:err.expose ? err.message : "Screening failed"}); }
  }
  results.sort((a,b)=>(b.aiScore??0)-(a.aiScore??0));
  return {results,failures};
}
