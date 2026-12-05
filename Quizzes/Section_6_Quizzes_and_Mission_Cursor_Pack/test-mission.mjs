import assert from "node:assert/strict";
import fs from "node:fs";
import {checkStage,simulate} from "./mission-engine.mjs";
const m=JSON.parse(fs.readFileSync(new URL("./section-6-story-mission.bilingual.json",import.meta.url)));
let count=0;
for(const s of m.stages.filter(s=>s.kind!=="cases")){
 assert.equal(checkStage(s,s.expected),true);count++;
 assert.equal(checkStage(s,[]),false);count++;
}
for(const c of m.cases){
 const r=simulate(c.call,c.consent,[]);
 assert.equal(r.status,c.expected,c.id);count++;
 assert.equal(r.log.length,c.expected==="recorded"?1:0);count++;
 if(c.id==="duplicate"){assert.equal(simulate(c.call,c.consent,r.log).status,"duplicate");count++}
}
console.log(`${count} assertions passed`);
