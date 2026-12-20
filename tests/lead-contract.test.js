/* C03 — exercise production handlers with synthetic requests and an in-process receiver. */
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const repo=fileURLToPath(new URL('../',import.meta.url));
const root=process.env.C03_ROOT || (existsSync(join(repo,'api/send-lead.js'))?repo:join(repo,'candidate-final'));
const strict=(process.env.C03_REQUIRE_PASS||'1')==='1';
for(const k of ['KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID'])delete process.env[k];
const received=[];let mode='accept';
globalThis.fetch=async(url,options)=>{
  assert.equal(new URL(url).hostname,'api.telegram.org');
  assert.equal(options.method,'POST');
  if(strict)assert.ok(options.signal instanceof AbortSignal);
  const body=JSON.parse(options.body);received.push(body);
  assert.deepEqual(Object.keys(body).sort(),['chat_id','disable_web_page_preview','text']);
  assert.equal(body.chat_id,'synthetic-in-memory-receiver');
  switch(mode){
    case 'offline':throw Error('Synthetic disconnection');
    case 'http':return Response.json({ok:false},{status:502});
    case 'rejected':return Response.json({ok:false,detail:'mock-body-never-echo'});
    case 'nonjson':return new Response('mock-body-never-echo',{status:200});
    default:return Response.json({ok:true});
  }
};
const load=p=>import(pathToFileURL(join(root,p)).href);
const lead=await load('api/send-lead.js'), feedback=await load('api/feedback.js');
const input={name:'Synthetic request',phone:'+7 000 000 00 00',comment:'C03 fixture note',
  type:'Synthetic estimate',source:'Audit fixture',subject:'Fixture',email:'fixture@example.invalid',
  page_url:'https://example.test/schools/?user=do-not-forward-query#private-fixture',
  page_title:'do-not-forward-title',attachment:'do-not-forward-attachment',classRoster:'do-not-forward-names'};
function reqLead(data=input){
 const form=new FormData();for(const [k,v] of Object.entries(data))form.set(k,v);
 return new Request('https://example.test/api/send-lead',{method:'POST',body:form});
}
function reqFeedback(data={about:{device:'fixture device'},tasks:[{n:1,title:'fixture',result:'done',file:'do-not-forward-attachment'}],unknown:'do-not-forward-extra'}){
 return new Request('https://example.test/api/feedback',{method:'POST',headers:{'Content-Type':'application/json','x-forwarded-for':'192.0.2.53'},body:JSON.stringify(data)});
}
assert.equal((await lead.POST(reqLead({name:'',phone:'123'}))).status,400);
assert.equal((await feedback.POST(reqFeedback({about:{version:'synthetic'}}))).status,400);
assert.equal((await lead.POST(reqLead())).status,500);
assert.equal((await feedback.POST(reqFeedback())).status,503);
assert.equal(received.length,0);
process.env.TELEGRAM_BOT_TOKEN='synthetic-not-a-real-token';
process.env.TELEGRAM_CHAT_ID='synthetic-in-memory-receiver';
const findings=[];
for(const [kind,handler,request] of [['lead',lead.POST,reqLead],['feedback',feedback.POST,reqFeedback]]){
 for(mode of ['http','offline','rejected','nonjson']){
   const res=await handler(request()); const {status,message}=await res.json();
   assert.ok(!String(message).includes('mock-body-never-echo'));
   if(['http','offline'].includes(mode))assert.equal(res.status,502);
   if(res.status===200 && status==='success')findings.push(kind+' accepts '+mode+' fake acknowledgment');
 }
 mode='accept';
 const res=await handler(request()); assert.equal(res.status,200);assert.equal((await res.json()).status,'success');
 const result=received.at(-1).text;
 for(const item of ['do-not-forward-title','do-not-forward-attachment','do-not-forward-names','do-not-forward-extra'])assert.ok(!result.includes(item));
 if(result.includes('do-not-forward-query')||result.includes('private-fixture'))findings.push(kind+' forwarded URL query/fragment');
 if(kind==='lead'){assert.ok(result.includes('Synthetic request'));if(strict)assert.match(result, /Страница: \/schools(?:\n|$)/);}
}
for(const key of ['website_hp','hp_field']){
 const before=received.length;
 await lead.POST(reqLead({...input,[key]:'synthetic trap'}));
 if(received.length!==before)findings.push('lead external forward from auxiliary '+key);
}
console.log('C03 handlers: empty/invalid/unconfigured guards, synthetic refusal/offline/valid recovery, JSON shape and allowlisted data.');
console.log(JSON.stringify({findings}));
if(strict)assert.deepEqual(findings,[]);
