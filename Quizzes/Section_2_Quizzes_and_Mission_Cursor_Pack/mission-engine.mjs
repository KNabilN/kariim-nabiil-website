// Pure reference evaluator; adapt to existing engine, do not replace it.
export function evaluate(stage, response) {
  if (stage.type === "order") return Array.isArray(response) && response.length === stage.expected.length && response.every((v,i)=>v===stage.expected[i]);
  if (stage.type === "multi") return Array.isArray(response) && response.length === stage.expected.length && new Set(response).size === response.length && stage.expected.every(v=>response.includes(v));
  if (stage.type === "match") return response !== null && typeof response === "object" && !Array.isArray(response) && Object.keys(response).length === Object.keys(stage.expected).length && Object.entries(stage.expected).every(([k,v])=>response[k]===v);
  return false;
}
