import test from 'node:test';
import assert from 'node:assert/strict';
import {fragments,replaceOne} from '../assets/js/fragment-editor.js';
test('offsets distinguish repeated rows without touching CRLF, numbering, spacing, totals or either key',()=>{
  for(const [total,key] of [['Итого','Ответы учителю'],['Барлығы','Мұғалімге']]){
    const raw='## Tasks\r\n 1. Бірдей  \r\n 2. Бірдей  \r\n'+total+': 5\r\n## '+key+'\r\nЖабық / закрыто';
    const ranges=fragments(raw);
    assert.deepEqual(ranges.map(x=>x.text),['Бірдей','Бірдей']);
    assert.equal(replaceOne(raw,ranges[1],'Тексер'),raw.replace('2. Бірдей','2. Тексер'));
  }
});
test('a fragment API request allows only selected text, language and instruction before quota/provider',async()=>{
  Object.assign(process.env,{GEMINI_API_KEY:'fixture',GEMINI_MODELS:'fixture',FREE_ORDER:'gemini',OPENROUTER_API_KEY:'',ANTHROPIC_API_KEY:'',UPSTASH_REDIS_REST_URL:'',KV_REST_API_URL:''});
  const {POST}=await import('../api/ai.js');let calls=0;const original=globalThis.fetch;
  globalThis.fetch=async(input,init)=>{++calls;const body=JSON.parse(init.body);assert.match(JSON.stringify(body.contents),/Сложи 2 и 3/);return Response.json({candidates:[{content:{parts:[{text:'Сравни 2 и 3'}]},finishReason:'STOP'}]});};
  try{
    const req={task:'fragment',lang:'ru',source:'Сложи 2 и 3',notes:'Кратко'};
    const run=body=>POST(new Request('http://localhost/api/ai',{method:'POST',body:JSON.stringify(body)}));
    for(const extra of [{code:'fixture'},{previous:'old'},{grade:'7А'},{lang:'other'},{source:'a\nb'},{source:'x'},{notes:''},{notes:'a'.repeat(381)}])assert.equal((await run({...req,...extra})).status,400);
    assert.equal(calls,0);assert.equal((await run(req)).status,200);assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});
