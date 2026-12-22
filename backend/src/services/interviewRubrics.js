// Interview scores are independent of CV screening. One active version per vacancy.
export function starterInterviewCriteria(title) {
  return [
    { name: "Technical knowledge", description: `Accuracy and depth of job-related answers for ${title}.`, maxPoints: 35 },
    { name: "Practical problem solving", description: "Work through realistic job tasks and explain decisions.", maxPoints: 30 },
    { name: "Applied experience", description: "Describe relevant work, individual contribution and outcomes.", maxPoints: 25 },
    { name: "Communication of technical ideas", description: "Explain job-related reasoning clearly, without judging accent or personality.", maxPoints: 10 },
  ];
}

// Caller holds the vacancy row lock, making the active version shared and race-safe.
export async function createInterviewRubric(client, jobId, version, actorId, criteria) {
  const {rows:[rubric]}=await client.query(
    "INSERT INTO interview_rubrics(job_id,version,created_by) VALUES($1,$2,$3) RETURNING id,version",
    [jobId,version,actorId]);
  for(const [position,c] of criteria.entries()) {
    await client.query("INSERT INTO interview_rubric_criteria(rubric_id,name,description,max_points,position) VALUES($1,$2,$3,$4,$5)",
      [rubric.id,c.name,c.description,c.maxPoints,position]);
  }
  return rubric;
}

