import test from "node:test";
import assert from "node:assert/strict";
import { STAGES, filterApplications, pipelineSummary, canShortlist, canReject, canAssignMissing, scorePercent } from "../src/pages/hr/pipelineData.js";
import { screeningStage } from "../src/pages/hr/recruitmentMetrics.js";
const base = {status:"applied",jobId:"closed-role",jobTitle:"IT Support",department:"IT",candidateCode:"CAND-2026-001"};
test("seven stages include successful screenings and preserve the real stage of flagged candidates", () => {
  assert.equal(STAGES.length,7);
  const flagged={...base,aiScore:0,aiMaxScore:100,securityFlags:[{status:"pending_review"}]};
  assert.equal(screeningStage(flagged),"screened");
  assert.equal(screeningStage({...flagged,status:"interview"}),"interview");
  assert.equal(canShortlist(flagged),false);
});
test("filters combine candidate ID, closed vacancy, department and flag state; counts reflect filtered data", () => {
  const apps=[{...base,securityFlags:[{status:"cleared"}]},{...base,jobId:"other",candidateCode:"CAND-2026-002",status:"hired"}];
  const filters={search:"001",vacancy:"closed-role",department:"IT",security:"cleared"};
  const filtered=filterApplications(apps,[],filters);
  assert.equal(filtered.length,1);
  assert.deepEqual(pipelineSummary(filtered),{total:1,interview:0,hired:0,flags:1});
});
test("stage actions respect successful screening, flags, assignment and actual scores", () => {
  assert.equal(canShortlist(base),false);
  const screened={...base,aiScore:9,aiMaxScore:12};
  assert.equal(scorePercent(screened),75);
  assert.equal(canShortlist(screened),true);
  assert.equal(canShortlist({...screened,status:"interview",hasInterview:true}),false);
  assert.equal(canReject({...screened,securityFlags:[{status:"pending_review"}]}),false);
  assert.equal(canReject({...screened,securityFlags:[{status:"confirmed_concern"}]}),true);
  assert.equal(canShortlist({...screened,securityFlags:[{status:"confirmed_concern"}]}),false);
  assert.equal(canAssignMissing({...screened,status:"shortlisted"}),true);
});
