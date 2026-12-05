// Deterministic educational simulation, no network.
export function chunkWords(text,size,overlap=0){
 if(!Number.isInteger(size)||!Number.isInteger(overlap)||size<1||overlap<0||overlap>=size)throw Error('invalid chunk settings');
 const words=text.trim().split(/\s+/).filter(Boolean),chunks=[];
 for(let i=0;i<words.length;i+=size-overlap){chunks.push(words.slice(i,i+size).join(' '));if(i+size>=words.length)break;}return chunks;
}
export function parseSections(raw){
 const obj=JSON.parse(raw);if(!obj||!Array.isArray(obj.sections))throw Error('invalid sections');
 const ids=new Set(),rows=[];
 for(const s of obj.sections){
 if(!s||typeof s.section!=='string'||!s.section.trim()||!Object.hasOwn(s,'content'))throw Error('invalid section');
 const c=s.content;if(c==null||(typeof c==='string'&&!c.trim())||(Array.isArray(c)&&!c.length)||(typeof c==='object'&&!Array.isArray(c)&&!Object.keys(c).length))continue;
 if(typeof c!=='string'&&typeof c!=='object')throw Error('invalid content');
 if(ids.has(s.section))throw Error('duplicate section');ids.add(s.section);
 rows.push({id:s.section,text:typeof c==='string'?c:JSON.stringify(c),metadata:{section:s.section}});
 }return rows;
}
export const records=[{id:'volunteer',vector:[1,0],section:'activities'},{id:'education',vector:[.9,.1],section:'education'},{id:'skills',vector:[0,1],section:'skills'},{id:'summary',vector:[.4,.6],section:'summary'}];
export function search(query,k,rows=records){
 if(!Array.isArray(query)||query.length!==2||!query.every(Number.isFinite)||!Number.isInteger(k)||k<1)throw Error('invalid query');
 return rows.map((r,i)=>({id:r.id,I:i,D:r.vector.reduce((s,v,j)=>s+(v-query[j])**2,0)})).sort((a,b)=>a.D-b.D||a.I-b.I).slice(0,k);
}
export function aligned(vectorIds,textIds,metadataIds){
 return [textIds,metadataIds].every(a=>a.length===vectorIds.length&&a.every((id,i)=>id===vectorIds[i]))&&new Set(vectorIds).size===vectorIds.length;
}
const expected={prepare:'markdown',index:['read','split','embed','add'],semantic:'semantic',schema:['education','skills'],align:['volunteer','education','skills','summary']};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function runCase(id){
 switch(id){
 case 'graduation':return search([1,0],2).some(x=>x.id==='education');
 case 'skills':return search([0,1],1)[0].id==='skills';
 case 'unknown':return answer('salary',search([1,0],4)).status==='missing';
 case 'bad_json':try{parseSections('{');return false}catch{return true}
 case 'empty':return parseSections('{"sections":[{"section":"empty","content":[]}]}').length===0;
 case 'mapping':return !aligned(['a','b'],['b','a'],['a','b']);
 default:return false;
 }
}
export function answer(intent,hits){
 const required={graduation:'education',skills:'skills'}[intent];
 return required&&hits.some(x=>x.id===required)?{status:'supported',evidence:required}:{status:'missing',evidence:null};
}
export function validateStage(id,value){
 if(id==='retrieve')return Number.isInteger(value)&&value>=1&&value<=4&&search([1,0],value).some(x=>x.id==='education');
 if(id==='deliver')return ['graduation','skills','unknown','bad_json','empty','mapping'].every(c=>value?.includes(c)&&runCase(c));
 return Object.hasOwn(expected,id)&&equal(expected[id],value);
}
