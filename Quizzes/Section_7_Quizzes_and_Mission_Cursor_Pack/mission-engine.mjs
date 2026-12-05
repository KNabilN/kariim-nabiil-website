import {readFileSync} from 'node:fs';
export const mission=JSON.parse(readFileSync(new URL('./section-7-story-mission.bilingual.json',import.meta.url),'utf8'));
const f=mission.fixtures;
export function chunks(size,overlap){if(!Number.isInteger(size)||!Number.isInteger(overlap)||size<1||overlap<0||overlap>=size)throw Error('invalid_window');const w=f.chunkText.split(' '),out=[];for(let i=0;i<w.length;i+=size-overlap){out.push(w.slice(i,i+size).join(' '));if(i+size>=w.length)break;}return out;}
export function cosine(a,b){if(a.length!==b.length||!a.length)throw Error('dimension');const n=Math.hypot(...a)*Math.hypot(...b);if(!n)throw Error('zero_vector');return a.reduce((s,x,i)=>s+x*b[i],0)/n;}
export function vectorRank(){return [...f.documents].sort((a,b)=>cosine(b.vector,f.queryVector)-cosine(a.vector,f.queryVector)).map(d=>d.id);}
export function search(mode,weight=.5){if(!['keyword','semantic','hybrid'].includes(mode)||!Number.isFinite(weight)||weight<0||weight>1)throw Error('search');const score=v=>mode==='hybrid'?v.keyword*(1-weight)+v.semantic*weight:v[mode];return Object.entries(f.searchScores).sort((a,b)=>score(b[1])-score(a[1])).map(([id])=>id);}
export function applicable(region,date,topic){return f.documents.filter(d=>d.region===region&&d.effective<=date&&(!d.superseded||date<d.superseded)&&(topic==='refund'?d.id.startsWith('p'):topic==='shipping'?d.id==='s4':false));}
export function answer(region,date,topic){const d=applicable(region,date,topic);return d.length===1?{source:d[0].id,text:d[0].text}:{source:null,text:mission.ui.noEvidence};}
export function rerank(k){if(!Number.isInteger(k)||k<1||k>f.initialRank.length)throw Error('invalid_k');const pool=f.initialRank.slice(0,k);return pool.find(id=>applicable('EG','2026-06-01','refund').some(d=>d.id===id))??null;}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validate(id,input){switch(id){
case 'goal':return same(input,['retrieve','augment','generate']);
case 'metadata':return input?.region==='EG'&&input?.date==='2026-06-01'&&input?.source===answer(input.region,input.date,'refund').source;
case 'fixed':try{return chunks(input.size,input.overlap).some(c=>c.includes(f.chunkPhrase));}catch{return false;}
case 'semantic':return ['s1','s2'].every(k=>input?.[k]==='refund')&&['s3','s4'].every(k=>input?.[k]==='shipping');
case 'search':try{return ['keyword','semantic','hybrid'].every(k=>input.compared.includes(k))&&search(input.mode,input.weight)[0]==='p2';}catch{return false;}
case 'vector':return same(input,vectorRank().slice(0,2));
case 'rerank':try{return rerank(input.k)==='p2'&&input.selected==='p2';}catch{return false;}
case 'delivery':return f.tests.every(t=>input?.[t.id]===t.expected&&answer(t.region,t.date,t.topic).source===t.expected);
default:return false;}}
