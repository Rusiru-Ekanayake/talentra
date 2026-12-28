import test from "node:test";
import assert from "node:assert/strict";
import { screeningStage, extractedSkills, countHiredThisMonth } from "../src/pages/hr/recruitmentMetrics.js";

test("screened candidates appear in Screened even when their human decision remains Applied", () => {
  assert.equal(screeningStage({status:"applied",aiScore:0,aiMaxScore:50}),"screened");
  assert.equal(screeningStage({status:"applied"}),"applied");
  assert.equal(screeningStage({status:"applied",aiScore:0,aiMaxScore:0}),"applied");
  for (const status of ["interview","decision_pending","offer","hired","rejected"]) {
    assert.equal(screeningStage({status,aiScore:5,aiMaxScore:10}),status);
  }
});

test("candidate profile uses the returned skill list rather than a hardcoded list", () => {
  const skills = ["Kubernetes", "Rust", "Terraform", "SQL", "kubernetes", " ", null];
  assert.deepEqual(extractedSkills({aiSkills:skills}),["Kubernetes","Rust","Terraform","SQL"]);
  assert.deepEqual(extractedSkills({anonymisedCvText:"Python"}),[]);
  assert.equal(extractedSkills({aiSkills:Array.from({length:18},(_,i)=>"Skill "+i)}).length,18);
});

test("hired this month counts hiring dates, not application dates", () => {
  const now = new Date(2026, 11, 28, 12);
  const december = new Date(2026, 11, 1, 12).toISOString();
  const november = new Date(2026, 10, 1, 12).toISOString();
  const apps = [
    {status:"hired", appliedDate:"2026-11-01", hiredAt:december},
    {status:"hired", appliedDate:"2026-12-01", hiredAt:november},
    {status:"offer", appliedDate:"2026-12-01", hiredAt:december},
    {status:"hired", appliedDate:"2026-12-01", hiredAt:null}
  ];
  assert.equal(countHiredThisMonth(apps, now),1);
});
