import {readFileSync} from 'node:fs';
export const mission = JSON.parse(readFileSync(new URL('./section-4-story-mission.bilingual.json',import.meta.url),'utf8'));
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
export function schedule(tasks,mode){
 let cursor=0;
 const bars=tasks.map(t=>{const start=mode==='concurrent'?0:cursor;cursor+=t.seconds;return {id:t.id,start,end:start+t.seconds};});
 return {bars,seconds:Math.max(0,...bars.map(t=>t.end))};
}
export function review(actions){
 let revisions=0;
 for(const a of actions){
  if(revisions>=2)return {status:'needs_review',revisions};
  if(a==='repair')return {status:'approved',revisions:revisions+1};
  if(a==='amplify')revisions++;
 }
 return {status:revisions>=2?'needs_review':'not_approved',revisions};
}
export function runFixture(id){
 switch(id){
 case 'normal':return {status:'approved',workers:3};
 case 'unrelated':return {status:'rejected',workers:0};
 case 'missing':return {status:'incomplete',workers:2};
 case 'limit':return {status:'needs_review',workers:3};
 default:throw Error('unknown fixture');
 }
}
export function validateStage(id,input){
 const s=mission.stages.find(s=>s.id===id);if(!s)return false;
 switch(id){
 case 'scope':return Array.isArray(input)&&same([...input].sort(),[...s.expected].sort());
 case 'chain':return same(input,s.expected);
 case 'routing':case 'interface':return s.cases.every(c=>input?.[c.id]===c.expected);
 case 'orchestrate':return s.cases.every(c=>input?.assignments?.[c.id]===c.expected)&&s.cases.every(c=>input?.completed?.includes(c.id))&&input?.synthesized===true;
 case 'parallel':return input?.mode==='concurrent'&&input?.ran===true;
 case 'review':return Array.isArray(input)&&review(input).status==='approved';
 case 'delivery':return s.cases.every(c=>input?.[c.id]?.observed===runFixture(c.id).status&&input?.[c.id]?.verified===true);
 default:return false;
 }
}
