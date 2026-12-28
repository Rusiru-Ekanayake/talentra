import test from "node:test";
import assert from "node:assert/strict";
import {allocateRubricPoints} from "../src/services/rubricWeights.js";
import {groundJobSkills} from "../src/services/ai/jobSkills.js";
import {rubricSchema} from "../src/controllers/rubricController.js";

test("AI-proposed weights are proportionally allocated to 100 marks", () => {
  assert.deepEqual(allocateRubricPoints([60,40,20]),[50,33,17]);
  assert.deepEqual(allocateRubricPoints([10,70,20]),[10,70,20]);
  assert.equal(allocateRubricPoints([1,1,1]).reduce((a,b)=>a+b,0),100);
  assert.ok(allocateRubricPoints([100000,1,1]).every(p=>p>=1));
  assert.equal(allocateRubricPoints(Array(101).fill(1)).reduce((a,b)=>a+b,0),100);
  assert.deepEqual(allocateRubricPoints([]),[]);
});

test("only grounded skills count toward the 100-point budget", () => {
  const result = groundJobSkills({
    essential:[{name:"Windows",weight:60},{name:"macOS",weight:30},{name:"AWS",weight:40}],
    desirable:[{name:"help desk experience",weight:10}]
  },"Windows and macOS.\nHelp desk experience (preferred).");
  assert.equal(result.omitted,1);
  assert.equal(result.defaultedWeights,0);
  assert.deepEqual(result.criteria.map(c=>c.maxPoints),[60,30,10]);
  assert.equal(result.totalPoints,100);
});

test("invalid model weight does not discard grounded skills", () => {
  const result=groundJobSkills({essential:[{name:"Windows",weight:0},{name:"macOS",weight:3}],desirable:[]},"Windows and macOS");
  assert.equal(result.defaultedWeights,1);
  assert.equal(result.criteria.length,2);
  assert.equal(result.totalPoints,100);
});

test("rubric publication rejects any total other than 100", () => {
  const criteria = [{name:"Windows",maxPoints:60},{name:"macOS",maxPoints:60}];
  assert.equal(rubricSchema.safeParse({criteria}).success,false);
  assert.equal(rubricSchema.safeParse({criteria:[{name:"Windows",maxPoints:90}]}).success,false);
  assert.equal(rubricSchema.safeParse({criteria:[{name:"Windows",maxPoints:60},{name:"macOS",maxPoints:40}]}).success,true);
});
