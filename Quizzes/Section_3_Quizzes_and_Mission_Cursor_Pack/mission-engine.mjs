export function legacy(request,x,y){
 if(typeof request!=='string')return {error:'invalid_input',trace:['type check']};
 const root=request.includes('*')?'multiplication':request.includes('+')?'add':request.includes('-')?'subtraction':'divide';
 return {...dispatch(JSON.stringify({root,x,y})),root,trace:['literal symbol check',root]};
}
export function dispatch(text){
 let d; try{d=JSON.parse(text)}catch{return {error:'invalid_json'};}
 const operations=new Map([['add',(x,y)=>x+y],['subtraction',(x,y)=>x-y],['multiplication',(x,y)=>x*y],['divide',(x,y)=>x/y]]);
 if(!d||typeof d!=='object'||Array.isArray(d)||!operations.has(d.root))return {error:'invalid_route'};
 if(typeof d.x!=='number'||typeof d.y!=='number'||!Number.isFinite(d.x)||!Number.isFinite(d.y))return {error:'invalid_operands'};
 if(d.root==='divide'&&d.y===0)return {error:'division_by_zero'};
 const result=operations.get(d.root)(d.x,d.y);
 return Number.isFinite(result)?{result}:{error:'invalid_result'};
}
const equal=(a,b)=>Array.isArray(b)?Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>a[i]===v):b&&typeof b==='object'?a&&typeof a==='object'&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]):a===b;
export function validateStage(stage,answer){
 if(stage.type==='legacyTrace')return answer?.cause===stage.expected&&stage.cases.every(c=>answer?.runs?.includes(c.id));
 if(stage.type==='acceptance')return stage.cases.every(c=>answer?.runs?.includes(c.id)&&answer?.predictions?.[c.id]===c.expected);
 return Boolean(equal(answer,stage.expected));
}
