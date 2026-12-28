import test from "node:test";
import assert from "node:assert/strict";
import {isStarterRubric, skillCategory, suggestedCriteria} from "../src/pages/hr/jobSkillDraft.js";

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
  const criteria = suggestedCriteria({essential:["Windows","macOS","Windows"],desirable:["help desk experience"]},100);
  assert.deepEqual(criteria,[
    {id:100,name:"Windows",description:"Must-have",maxPoints:10},
    {id:101,name:"macOS",description:"Must-have",maxPoints:10},
    {id:102,name:"help desk experience",description:"Nice-to-have",maxPoints:5}
  ]);
  assert.equal(skillCategory("Desirable"),"Nice-to-have");
  assert.equal(skillCategory("Essential"),"Must-have");
  assert.equal(skillCategory("Nice-to-have"),"Nice-to-have");
});
