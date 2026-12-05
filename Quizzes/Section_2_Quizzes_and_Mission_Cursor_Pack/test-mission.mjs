import fs from "node:fs"; import assert from "node:assert/strict"; import {evaluate} from "./mission-engine.mjs";
const m=JSON.parse(fs.readFileSync(new URL("./section-2-story-mission.bilingual.json",import.meta.url)));
for(const s of m.stages){assert.equal(evaluate(s,s.expected),true,s.id);assert.equal(evaluate(s,null),false);assert.equal(evaluate(s,[]),false);assert.equal(evaluate(s,{}),false);
if(s.type==="order") assert.equal(evaluate(s,[...s.expected].reverse()),false);
if(s.type==="multi"){assert.equal(evaluate(s,[...s.expected,s.expected[0]]),false);assert.equal(evaluate(s,s.expected.slice(1)),false);}
if(s.type==="match"){const wrong={...s.expected,[Object.keys(s.expected)[0]]:"wrong"};assert.equal(evaluate(s,wrong),false);}
for(const v of [s.title,s.dialogue,s.instruction,s.hint,s.success,s.incorrect,...s.items.map(i=>i.label),...(s.targets||[]).map(i=>i.label)]){assert.ok(v.ar&&v.en);}
}console.log("7 stage evaluators and bilingual fields passed");