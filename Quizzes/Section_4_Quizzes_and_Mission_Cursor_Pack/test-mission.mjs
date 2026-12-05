import assert from 'node:assert/strict';
import {mission,schedule,review,runFixture,validateStage} from './mission-engine.mjs';
let count=0;const check=(v)=>{assert.ok(v);count++};
for(const s of mission.stages){
 let input;
 if(s.id==='scope'||s.id==='chain')input=s.expected;
 if(['routing','interface'].includes(s.id))input=Object.fromEntries(s.cases.map(c=>[c.id,c.expected]));
 if(s.id==='orchestrate')input={assignments:Object.fromEntries(s.cases.map(c=>[c.id,c.expected])),completed:s.cases.map(c=>c.id),synthesized:true};
 if(s.id==='parallel')input={mode:'concurrent',ran:true};
 if(s.id==='review')input=['repair'];
 if(s.id==='delivery')input=Object.fromEntries(s.cases.map(c=>[c.id,{observed:runFixture(c.id).status,verified:true}]));
 check(validateStage(s.id,input));check(!validateStage(s.id,null));
}
const tasks=mission.stages.find(s=>s.id==='parallel').tasks;
check(schedule(tasks,'sequential').seconds===12);check(schedule(tasks,'concurrent').seconds===5);
check(review(['amplify','amplify','repair']).status==='needs_review');
check(review(['approve']).status==='not_approved');check(review(['amplify','repair']).status==='approved');
check(runFixture('unrelated').workers===0);check(runFixture('missing').status==='incomplete');
check(!validateStage('scope',['copy','copy','research']));
check(!validateStage('parallel',{mode:'concurrent',ran:false}));
check(!validateStage('orchestrate',{assignments:{o1:'research',o2:'copy',o3:'plan'},completed:['o1'],synthesized:true}));
console.log(`${count} assertions passed`);
