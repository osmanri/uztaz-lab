// Synthetic-only behavioral audit, not a provider integration test.
import assert from 'node:assert/strict';
Object.assign(process.env,{UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:'',KV_REST_API_URL:'',KV_REST_API_TOKEN:'',GEMINI_API_KEY:'fixture',GEMINI_MODELS:'fixture-model',OPENROUTER_API_KEY:'fixture',OPENROUTER_MODELS:'fixture-model',ANTHROPIC_API_KEY:'fixture',ANTHROPIC_MODEL:'fixture-model',ANTHROPIC_BASE_URL:'https://anthropic.invalid',AI_PRO_CODES:'fixture-code'});
let flagged=false;const fake='1. Сравните два';let seen=[];
globalThis.fetch=async (input,init={})=>{
  const req=input instanceof Request?input:new Request(input,init);const host=new URL(req.url).hostname;
  seen.push(host);
  if(host==='anthropic.invalid')return Response.json({id:'fixture',type:'message',role:'assistant',content:[{type:'text',text:fake}],stop_reason:flagged?'max_tokens':'end_turn'});
  if(host==='openrouter.ai')return Response.json({choices:[{message:{content:fake},finish_reason:flagged?'length':'stop'}]});
  if(host==='generativelanguage.googleapis.com')return Response.json({candidates:[{content:{parts:[{text:fake}]},finishReason:flagged?'MAX_TOKENS':'STOP'}]});
  throw Error('unexpected host blocked');
}
const {POST}=await import('../api/ai.js');
for(const transport of ['gemini','openrouter','anthropic']){
 for(flagged of [false,true]){
  seen=[];process.env.FREE_ORDER=transport==='anthropic'?'gemini':transport;
  const body={task:'test',subject:'Информатика',topic:'Синтетический материал',...(transport==='anthropic'?{code:'fixture-code'}:{})};
  const res=await POST(new Request('http://fixture.invalid/api/ai',{method:'POST',body:JSON.stringify(body)}));
  const out=await res.json();assert.equal(res.status,flagged?422:200);assert.equal(out.status,flagged?'incomplete':'success');assert.equal(Boolean(out.truncated),flagged);assert.equal(out.text,fake);assert.equal(seen.length,1);console.log('AUDIT',transport,flagged?'explicit_truncation':'ordinary_stop',res.status,out.status,!!out.truncated,seen.length, out.text===fake);
 }
}
