// Deterministic reference only. No network, Python execution, or real publishing.
import {readFileSync} from 'node:fs';
const mission=JSON.parse(readFileSync(new URL('./section-11-story-mission.bilingual.json',import.meta.url),'utf8'));
const equal=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(b);return Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k)&&equal(a[k],b[k]));};
export function validateStage(id,answer){const s=mission.stages.find(x=>x.id===id);return Boolean(s&&equal(answer,s.config.expected));}
export function validateEvaluation(e){return !!e&&typeof e.strengths==='string'&&e.strengths.trim().length>0&&['weaknesses','missing_tools'].every(k=>Array.isArray(e[k])&&e[k].every(v=>typeof v==='string'&&v.trim().length>0));}
export function runCrew({evaluation={strengths:'Python and SQL',weaknesses:['Workflow automation','Multi-agent development'],missing_tools:['n8n','CrewAI']},searchAvailable=true,toolAgent='researcher'}={}){
 const trace=['evaluate'];if(!validateEvaluation(evaluation))return {status:'invalid_schema',trace,published:false};
 trace.push('research');if(toolAgent!=='researcher')return {status:'tool_not_allowed',trace,published:false};
 if(!searchAvailable)return {status:'missing_evidence',trace,published:false};
 trace.push('write','format','human_review');return {status:'review_required',trace,published:false,salary:null,draft:mission.fixtures.draft,source:'market-1'};
}
export function createMemory(){const sessions=new Map(),durable=new Map(),entities=new Map();const key=(u,s)=>JSON.stringify([u,s]);return {remember(u,s,fact,approved=false){sessions.set(key(u,s),fact);if(approved)durable.set(u,fact);},recall(u,s){return sessions.get(key(u,s))??durable.get(u)??null;},relate(u,entity,relation,target){entities.set(key(u,entity),{relation,target});},relation(u,entity){return entities.get(key(u,entity))??null;},clearSession(u,s){sessions.delete(key(u,s));},clearUser(u){durable.delete(u);for(const map of [sessions,entities])for(const k of map.keys())if(JSON.parse(k)[0]===u)map.delete(k);}};}
export function runCase(id){switch(id){case 'happy':return runCrew().status==='review_required'&&!runCrew().published;case 'invalid':return runCrew({evaluation:{}}).status==='invalid_schema';case 'searchfail':return runCrew({searchAvailable:false}).status==='missing_evidence';case 'badtool':return runCrew({toolAgent:'writer'}).status==='tool_not_allowed';case 'memory':{const m=createMemory();m.remember('a','1','n8n',true);m.clearSession('a','1');return m.recall('a','2')==='n8n';}case 'privacy':{const m=createMemory();m.remember('a','1','n8n',true);return m.recall('b','1')===null;}default:return false;}}
