export function checkStage(stage, selected) {
 if (!Array.isArray(selected) || !Array.isArray(stage.expected) || stage.kind==="cases") return false;
 if(stage.kind==="order") return JSON.stringify(selected)===JSON.stringify(stage.expected);
 return selected.length===stage.expected.length && new Set(selected).size===selected.length && stage.expected.every(x=>selected.includes(x));
}
export function simulate(call, consent, log) {
 if (!call) return {status:"none",log};
 if (!["record_user_details","record_unknown_question"].includes(call.name)) return {status:"denied",log};
 if(typeof call.id!=="string" || !call.id) return {status:"invalid",log};
 let args; try {args=JSON.parse(call.arguments)} catch {return {status:"invalid",log}}
 if(!args || typeof args!=="object" || Array.isArray(args)) return {status:"invalid",log};
 const lead=call.name==="record_user_details";
 const allowed=lead?["email","name","notes"]:["question"];
 if(Object.keys(args).some(k=>!allowed.includes(k)) || Object.values(args).some(v=>typeof v!=="string" || v.length>500)) return {status:"invalid",log};
 if(lead && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email||"")) return {status:"invalid",log};
 if(!lead && !args.question?.trim()) return {status:"invalid",log};
 if(lead && consent!==true) return {status:"denied",log};
 if(log.some(x=>x.id===call.id)) return {status:"duplicate",log};
 return {status:"recorded",log:[...log,{id:call.id,name:call.name,args}]};
}
