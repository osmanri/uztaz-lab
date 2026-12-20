// Synthetic requests only. No provider, storage, Telegram or accounts are contacted.
import test from 'node:test';
import assert from 'node:assert/strict';

test('cached Pro signup is retired; a school or existing-access question is still delivered', async (t) => {
  const { POST } = await import('../api/send-lead.js');
  let deliveries = 0;
  t.mock.method(globalThis, 'fetch', async () => { deliveries++; return Response.json({ok:true}); });
  process.env.TELEGRAM_BOT_TOKEN='mock-receiver'; process.env.TELEGRAM_CHAT_ID='mock-destination';
  const submit = type => {
    const form = new FormData();
    for (const [k,v] of Object.entries({type,name:'Fixture',phone:'+7'+'0'.repeat(10),source:'pricing',page_url:'/pricing'})) form.set(k,v);
    return POST(new Request('https://example.test/api/send-lead',{method:'POST',body:form}));
  };
  for (const offer of ['Учитель Pro (ранний доступ)','Мұғалім Pro (ерте қолжетімділік)']) {
    const response=await submit(offer);
    assert.equal(response.status,410); assert.equal((await response.json()).status,'error');
  }
  assert.equal(deliveries,0);
  for (const other of ['Лицензия для школы','Другой вопрос по тарифам','Помощь с существующим доступом']) {
    assert.equal((await submit(other)).status,200);
  }
  assert.equal(deliveries,3);
});

test('standard quota is shared by guest and login; issued access stays limited on its existing terms', async t => {
  for (const k of ['ANTHROPIC_API_KEY','OPENROUTER_API_KEY','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN']) delete process.env[k];
  Object.assign(process.env,{GEMINI_API_KEY:'fixture',GEMINI_MODELS:'fixture',FREE_ORDER:'gemini',AI_PRO_CODES:'fixture-existing'});
  const { POST } = await import('../api/ai.js');
  let time = 1700000000000, calls = 0;
  t.mock.method(Date,'now',()=>time);
  t.mock.method(globalThis,'fetch',async url => {
    assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com');
    calls++; return Response.json({candidates:[{content:{parts:[{text:'fixture'}]}}]});
  });
  const run = (code, signedIn=false, lang='ru') => POST(new Request('https://example.test/api/ai',{method:'POST',
    headers:{'x-forwarded-for':'192.0.2.61',...(signedIn ? {cookie:'session=synthetic'} : {})},
    body:JSON.stringify({task:'tasks',subject:'fixture',topic:'fixture',lang,code})}));
  for (let n=1; n<=6; n++) {
    const res=await run('',n%2===0), j=await res.json();
    assert.equal(res.status,200); assert.equal(j.left,6-n); assert.equal(j.max,6);
  }
  for (const lang of ['ru','kk']) {
    const res=await run('',true,lang), j=await res.json(); assert.equal(res.status,429);
    assert.equal(j.left,0); assert.match(j.message,/6/); assert.match(j.message,/24/); assert.doesNotMatch(j.message,/pro|купить|подписк/i);
  }
  assert.equal(calls,6);
  for (let n=1; n<=60; n++) {
    const res=await run('fixture-existing'),j=await res.json();
    assert.equal(res.status,200); assert.equal(j.pro,true); assert.equal(j.left,60-n); assert.equal(j.max,60);
  }
  assert.equal((await run('fixture-existing')).status,429); assert.equal(calls,66);
  time+=3600001;
  assert.equal((await run('fixture-existing')).status,200);
  assert.equal((await run('')).status,429);
  time+=23*3600000;
  assert.equal((await run('')).status,200);
});
