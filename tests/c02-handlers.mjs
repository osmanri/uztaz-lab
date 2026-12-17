import {pathToFileURL,fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const project=fileURLToPath(new URL('../',import.meta.url));
const root=process.env.C02_ROOT || (existsSync(join(project,'api','ai.js'))?project:join(project,'site'));
for(const name of ['ANTHROPIC_API_KEY','OPENROUTER_API_KEY','GEMINI_API_KEY','GEMINI_MODELS','GEMINI_MODEL','AI_PRO_CODES','FREE_ORDER','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID']){
  delete process.env[name];
}
Object.assign(process.env,{GEMINI_API_KEY:'synthetic-not-a-key',GEMINI_MODELS:'synthetic-local',FREE_ORDER:'gemini',
  AI_PRO_CODES:'C02-SYNTHETIC-PRO',TELEGRAM_BOT_TOKEN:'not-a-real-bot-key',TELEGRAM_CHAT_ID:'mock-only'});
const called={aiFree:0,aiPro:0,lead:0};let fail=false,lastLead='';
globalThis.fetch=async(input,options)=>{
 const u=new URL(typeof input==='string'?input:input.url);
 const body=JSON.parse(options.body);
 if(u.hostname==='generativelanguage.googleapis.com'){
  const cap=body.generationConfig.maxOutputTokens;
  assert.ok([6000,8000].includes(cap));called[cap===6000?'aiFree':'aiPro']++;
  return fail?Response.json({}, {status:500}):Response.json({candidates:[{content:{parts:[{text:'Synthetic course material only.'}]}}]});
 }
 if(u.hostname==='api.telegram.org'){
  called.lead++;lastLead=body.text;
  assert.equal(body.chat_id,'mock-only');
  return Response.json({ok:true});
 }
 throw new Error('NETWORK PROHIBITED: '+u.hostname);
};
const load=path=>import(pathToFileURL(join(root,path)).href);
const ai=await load('api/ai.js'),verify=await load('api/verify.js'),lead=await load('api/send-lead.js');
const req=(route,body,headers={})=>new Request('https://example.test/'+route,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json',...headers}});
const base={task:'tasks',subject:'Fixture subject',topic:'Fixture topic',grade:'7',lang:'ru'};
const request=(ip,code='')=>ai.POST(req('api/ai',{...base,code},{'x-forwarded-for':ip}));
for (const [code,valid] of [['C02-SYNTHETIC-PRO',true],['C02-INVALID',false]]) {
 const response=await verify.POST(req('api/verify',{code}));assert.equal((await response.json()).valid,valid);
}
assert.equal((await request('192.0.2.1','C02-INVALID')).status,403);
assert.equal(called.aiFree,0);
for(let n=1;n<=6;n++){
 const res=await request('192.0.2.1');const j=await res.json();assert.equal(res.status,200);assert.equal(j.left,6-n);assert.equal(j.max,6);assert.equal(j.pro,false);
}
assert.equal((await request('192.0.2.1')).status,429);
assert.equal((await request('192.0.2.2')).status,200);
for(let n=1;n<=60;n++){
 const res=await request(n%2?'192.0.2.11':'192.0.2.12','C02-SYNTHETIC-PRO');const j=await res.json();
 assert.equal(res.status,200);assert.equal(j.left,60-n);assert.equal(j.max,60);assert.equal(j.pro,true);
}
assert.equal((await request('192.0.2.13','C02-SYNTHETIC-PRO')).status,429);
fail=true;assert.notEqual((await request('192.0.2.3')).status,200);
fail=false;assert.equal((await (await request('192.0.2.3')).json()).left,4);
delete process.env.GEMINI_API_KEY;
assert.equal((await request('192.0.2.4')).status,503);
assert.equal(called.aiPro,60);
assert.equal(called.aiFree,9);
console.log('PASS actual local AI/verify API: 6→429 per synthetic IP, 60→429 per code across IPs, invalid403, unavailable503, provider failure consumes a request; mocked different output ceilings only.');
for (const source of ['pricing','order','schools']) {
 const f=new FormData();
 for(const [k,v] of Object.entries({name:'TEST ONLY',phone:'+7 000 000 00 00',type:'Synthetic inquiry',source,comment:'No real recipient',page_url:'https://example.test/'+source,page_title:'Synthetic',teacher_count:'51',displayed_price:'150000'})) f.set(k,v);
 const res=await lead.POST(new Request('https://example.test/api/send-lead',{method:'POST',body:f}));assert.equal(res.status,200);
 for(const marker of [source,'TEST ONLY','Synthetic inquiry'])assert.ok(lastLead.includes(marker));
 for(const marker of ['teacher_count','displayed_price','150000','Synthetic\n'])assert.ok(!lastLead.includes(marker));
}
assert.equal(called.lead,3);
console.log('PASS actual lead handler against in-process stub: three inquiry sources, no payment/seat activation or programmatic calculator fields.');
const {types}=await load('assets/js/files-store.js');
assert.deepEqual(Object.keys(types).sort(),['doc','docx','jpeg','jpg','pdf','png','ppt','pptx','txt','webp','xls','xlsx']);
const sql=readFileSync(join(root,'supabase/migrations/202612140001_teacher_files.sql'),'utf8');
assert.match(sql,/teacher-files','teacher-files',false,20971520/);
assert.match(sql,/select count\(\*\) < 100 and coalesce\(sum\(\(metadata->>'size'\)::bigint\),0\) <= 83886080/);
console.log('PASS source file allowlist/private bucket and pre-insertion 20 MiB/file, <100 and <=80 MiB capacity guards (SQL not executed).');
