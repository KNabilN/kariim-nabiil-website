import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {legacy,dispatch,validateStage} from './mission-engine.mjs';
const m=JSON.parse(readFileSync(new URL('./section-3-story-mission.bilingual.json',import.meta.url)));
assert.equal(legacy('+',5,2).result,7);
assert.equal(legacy('add',5,2).result,2.5);
assert.equal(legacy(10,5,2).error,'invalid_input');
for(const s of m.stages){
 let answer=s.expected;
 if(s.type==='legacyTrace')answer={cause:s.expected,runs:s.cases.map(c=>c.id)};
 if(s.type==='acceptance'){
 answer={runs:s.cases.map(c=>c.id),predictions:Object.fromEntries(s.cases.map(c=>[c.id,c.expected]))};
 for(const c of s.cases){const r=dispatch(c.response);assert.equal(r.error??String(r.result),c.expected);}
 }
 assert.equal(validateStage(s,answer),true,s.id);
 assert.equal(validateStage(s,null),false,s.id);
}
for(const root of ['constructor','__proto__','eval'])assert.equal(dispatch(JSON.stringify({root,x:1,y:2})).error,'invalid_route');
assert.equal(dispatch('{"root":"add","x":"2","y":3}').error,'invalid_operands');
assert.equal(dispatch('{"root":"multiplication","x":1e308,"y":1e308}').error,'invalid_result');
console.log('PASS: 7 stages, 8 acceptance fixtures, 3 legacy traces, 5 additional safety checks');
