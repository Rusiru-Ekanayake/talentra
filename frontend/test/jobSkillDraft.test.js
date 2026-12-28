import test from "node:test";
import assert from "node:assert/strict";
import {isStarterRubric, skillCategory, suggestedCriteria, rebalanceCriteria} from "../src/pages/hr/jobSkillDraft.js";

test("the old two-item placeholder is recognized only in an unsubmitted initial rubric", () => {
  const rubric = {version:"v1.0",isPublishedToAi:false,criteria:[
    {name:"Core Role Competencies",maxPoints:50},
    {name:"Problem Solving & Communication",maxPoints:50}
  ]};
  assert.equal(isStarterRubric(rubric),true);
  assert.equal(isStarterRubric({...rubric,isPublishedToAi:true}),false);
  assert.equal(isStarterRubric({...rubric,version:"v1.1"}),false);
});

test("AI suggestions create independently editable weighted criteria in both categories", () => {
  const criteria = suggestedCriteria({criteria:[
    {name:"Windows",description:"Must-have",maxPoints:50},
    {name:"macOS",description:"Must-have",maxPoints:30},
    {name:"help desk experience",description:"Nice-to-have",maxPoints:20}
  ]},100);
  assert.deepEqual(criteria,[
    {id:100,name:"Windows",description:"Must-have",maxPoints:50},
    {id:101,name:"macOS",description:"Must-have",maxPoints:30},
    {id:102,name:"help desk experience",description:"Nice-to-have",maxPoints:20}
  ]);
  assert.equal(skillCategory("Desirable"),"Nice-to-have");
  assert.equal(skillCategory("Essential"),"Must-have");
  assert.equal(skillCategory("Nice-to-have"),"Nice-to-have");
});

test("HR can rebalance a 120-point rubric without changing relative importance or skill names", () => {
  const original = [{name:"Windows",maxPoints:60},{name:"network troubleshooting",maxPoints:40},{name:"experience",maxPoints:20}];
  const adjusted = rebalanceCriteria(original);
  assert.deepEqual(adjusted.map(c=>c.maxPoints),[50,33,17]);
  assert.deepEqual(adjusted.map(c=>c.name),original.map(c=>c.name));
  assert.equal(adjusted.reduce((n,c)=>n+c.maxPoints,0),100);
});
