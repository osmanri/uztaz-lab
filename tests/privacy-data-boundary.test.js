import test from 'node:test';
import assert from 'node:assert/strict';

test('P08: synthetic transports only; provider text, feedback projection and safe failure diagnostics', async t=>{
  // Isolated node:test process. Explicitly do not use configured provider/KV/chat credentials.
  const env={GEMINI_API_KEY:'fixture-service',GEMINI_MODELS:'fixture-model',OPENROUTER_API_KEY:'',
    OPENROUTER_MODELS:'fixture-model',ANTHROPIC_API_KEY:'',ANTHROPIC_MODEL:'fixture-model',FREE_ORDER:'gemini',
    AI_PRO_CODES:'fixture-access',TELEGRAM_BOT_TOKEN:'fixture-bot',TELEGRAM_CHAT_ID:'fixture-destination',
    KV_REST_API_URL:'',KV_REST_API_TOKEN:'',UPSTASH_REDIS_REST_URL:'https://kv.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture-store',ANTHROPIC_BASE_URL:'https://anthropic.invalid'};
  const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
  t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
  const seen=[],logs=[];let scenario='ok';
  t.mock.method(console,'log',(...args)=>{logs.push(args.join(' '));});
  t.mock.method(globalThis,'fetch',async(input,init={})=>{
    const request=input instanceof Request?input:new Request(input,init), host=new URL(request.url).hostname;
    const body=JSON.parse(await request.text());seen.push({host,body});
    if(host==='kv.invalid')return Response.json({result:1});
    if(host==='api.telegram.org')return Response.json({ok:true});
    if(host==='generativelanguage.googleapis.com')return Response.json({candidates:[{content:{parts:[{text:'fixture-output'}]}}]});
    if(host==='anthropic.invalid')return Response.json({id:'fixture-id',type:'message',role:'assistant',content:[{type:'text',text:'fixture-output'}],stop_reason:'end_turn'});
    if(host==='openrouter.ai'){
      if(scenario==='text-error')return new Response('fixture-private-provider-echo');
      if(scenario==='json-error')return Response.json({error:{message:'fixture-private-provider-echo'},choices:[]});
      return Response.json({choices:[{message:{content:'fixture-output'}}]});
    }
    throw Error('Blocked unexpected destination');
  });
  const {POST:ai}=await import('../api/ai.js'),{POST:feedback}=await import('../api/feedback.js');
  const call=(handler,b)=>handler(new Request('http://local.invalid/fixture',{method:'POST',
    headers:{'Content-Type':'application/json','x-forwarded-for':'192.0.2.23'},body:JSON.stringify(b)}));
  const last=h=>JSON.stringify(seen.filter(c=>c.host===h).at(-1)?.body);
  const clean=s=>['fixture-private','fixture-access','fixture-service','192.0.2.23'].every(m=>!s.includes(m));
  const data={task:'lesson',subject:'math',topic:'fractions',source:'fixture-private-source',student:'fixture-private-person',notes:['fixture-private-list'],
    image:'fixture-private-photo',marks:['fixture-private-mark'],attachment:'fixture-private-file',token:'fixture-private-session',previous:'fixture-private-old'};
  // A previous service worker may still show the old generative-report buttons. The route
  // refuses both task names regardless of language or code without contacting KV or a provider.
  for (const task of ['soch','schoolreport']) for (const lang of ['ru','kk']) {
    for (const code of ['', 'fixture-unused-code']) {
      const before=seen.length;
      const r=await call(ai,{task,lang,code,subject:'fixture-private-subject',
        topic:'fixture-private-label',notes:'fixture-private-note'});
      assert.equal(r.status,410);
      assert.match((await r.json()).message,lang==='kk'?/Есеп ЖИ-сіз/:/Отчёт формируется без ИИ/);
      assert.equal(seen.length,before);
    }
  }
  for(const [order,host] of [['gemini','generativelanguage.googleapis.com'],['openrouter','openrouter.ai']]){
    process.env.FREE_ORDER=order;if(order==='openrouter')process.env.OPENROUTER_API_KEY='fixture-router';
    assert.equal((await call(ai,data)).status,200);
    assert.ok(clean(last(host)));assert.ok(last(host).includes('fractions'));
  }
  process.env.ANTHROPIC_API_KEY='fixture-anthropic';
  assert.equal((await call(ai,{...data,code:'fixture-access'})).status,200);
  assert.ok(clean(last('anthropic.invalid')));delete process.env.ANTHROPIC_API_KEY;
  process.env.FREE_ORDER='gemini';
  assert.equal((await call(ai,{task:'character',topic:'learner',subject:'fixture-private-stale',goals:'fixture-private-goals'})).status,200);
  assert.ok(clean(last('generativelanguage.googleapis.com')));
  assert.equal((await call(ai,{task:'docgame',source:'public teaching excerpt'})).status,200);
  assert.ok(last('generativelanguage.googleapis.com').includes('public teaching excerpt'));
  assert.equal((await call(ai,{task:'translate',source:'public teaching excerpt',topic:'fixture-private-topic',goals:'fixture-private-goals'})).status,200);
  assert.ok(clean(last('generativelanguage.googleapis.com')));
  assert.equal((await call(ai,{...data,previous:'public draft',revise:'shorten'})).status,200);assert.ok(last('generativelanguage.googleapis.com').includes('public draft'));
  process.env.FREE_ORDER='openrouter';delete process.env.GEMINI_API_KEY;
  for(const failure of ['text-error','json-error']){
    scenario=failure;const r=await call(ai,data);assert.notEqual(r.status,200);
    assert.ok(!JSON.stringify(await r.json()).includes('fixture-private'));assert.ok(clean(logs.join(' ')));
  }
  const before=seen.filter(c=>c.host==='api.telegram.org').length;
  assert.equal((await call(feedback,{about:{version:'v',hard:['fixture-private-list']},first:[{click:['fixture-private-list']}]})).status,400);
  assert.equal((await call(feedback,{about:{version:'current'}})).status,400);
  assert.equal((await call(feedback,{about:{rating:'5'},tasks:[{n:1,title:'task',result:'done',file:'fixture-private-file'}],
    first:[null],extra:'fixture-private-unrelated'})).status,200);
  const messages=seen.filter(c=>c.host==='api.telegram.org');assert.equal(messages.length,before+1);
  assert.deepEqual(Object.keys(messages.at(-1).body).sort(),['chat_id','disable_web_page_preview','text']);
  assert.ok(clean(last('api.telegram.org')) && last('api.telegram.org').includes('done'));
  // Rate/verification store is separate from the model; only logical quota/code operations.
  assert.ok(seen.filter(c=>c.host==='kv.invalid').every(c=>['INCR','EXPIRE','EXISTS'].includes(c.body[0]) && !JSON.stringify(c.body).includes('fixture-private')));
});

test('nearby lesson: data channel carries the opaque package, not plaintext or a cloud request',async()=>{
  const {link}=await import('../assets/js/local-link.js');
  const {pack,unpack}=await import('../assets/js/offline-folder.js');
  const saved=globalThis.RTCPeerConnection, fetchBefore=globalThis.fetch;
  const opts=[], pcs=[], calls=[], frames=[];
  globalThis.fetch=async()=>{calls.push(true);throw new Error('Network disabled for this test')};
  globalThis.RTCPeerConnection=class {
    constructor(options){opts.push(options);pcs.push(this)}
    close(){}
  };
  let handle;
  try{
    const filename='fixture-private-name.txt', message='fixture-private-content', password='fixture-not-a-real-password';
    const file=new Blob([message]), packet=await pack([{name:filename,date:1000,size:file.size}],password,()=>file);
    handle=link({blob:packet,onCode(){},onProgress(){},onDone(){},onError(){assert.fail('unexpected channel failure')}});
    const ch={label:'ustaz-1',bufferedAmount:0,close(){},send(value){frames.push(value)}};
    pcs[0].ondatachannel({channel:ch});
    await ch.onopen();
    assert.deepEqual(opts,[{iceServers:[]}]);
    assert.deepEqual(calls,[]);
    assert.equal(frames[0],String(packet.size));
    assert.ok(frames.slice(1).every(frame=>frame instanceof ArrayBuffer));
    const bytes=Buffer.concat(frames.slice(1).map(frame=>Buffer.from(frame)));
    assert.deepEqual(bytes,Buffer.from(await packet.arrayBuffer()));
    for(const value of [filename,message,password])assert.equal(bytes.includes(Buffer.from(value)),false);
    assert.equal(await (await unpack(new Blob([bytes]),password))[0].blob.text(),message);
  }finally{
    handle?.stop();globalThis.fetch=fetchBefore;
    if(saved===undefined)delete globalThis.RTCPeerConnection;else globalThis.RTCPeerConnection=saved;
  }
});
