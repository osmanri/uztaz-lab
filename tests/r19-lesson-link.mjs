// Test-only contract. No browser state, account, database, service, or product route.
import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCopy, sha256} from '../assets/js/lesson-files.js';
const planA={id:'DEMO-lesson-1',classroom:'5А',refs:[]},planB={id:'DEMO-lesson-2',classroom:'5Б',refs:[]};
async function fixture(){
  const rows=await Promise.all(['DEMO/001','DEMO/002','DEMO/003'].map(async(path,i)=>{
    const blob=new Blob([['aaa','bbb','ccc'][i]]);
    return {file:{path,id:'v'+(i+1),name:i===2?'Запас.txt':'Дроби.txt',size:blob.size},blob,sha:await sha256(await blob.arrayBuffer())};
  }));
  const catalog=rows.map(r=>r.file), local=new Map(rows.map(({file,blob,sha})=>[file.path,{id:file.id,blob,sha256:sha}]));
  return {catalog,local};
}
// The caller supplies the already-allowed object list for this lesson. This is NOT an access policy.
async function attach(lesson,path,{catalog,local}){
  const f=catalog.find(f=>f.path===path), row=local.get(path);
  if(!f||!f.id||!row?.sha256||await inspectCopy(f,row)!=='verified')return lesson;
  if(lesson.refs.some(ref=>ref.path===path))return lesson;
  return {...lesson,refs:[...lesson.refs,Object.freeze({path:f.path,id:f.id,size:f.size,digest:row.sha256})]};
}
// Only expose the name of a file that is currently available to this lesson.
// A successful byte check is about this device's copy, not current cloud access/version.
async function check(lesson,{catalog,local}){
  const states=await Promise.all(lesson.refs.map(async ref=>{
    const f=catalog.find(f=>f.path===ref.path);
    if(!f)return {state:'unavailable'}; // never consult the cache by itself
    if(f.id!==ref.id||f.size!==ref.size)return {state:'version-changed',name:f.name};
    const state=await inspectCopy({...f,sha256:ref.digest},local.get(f.path));
    return {state:state==='verified'?'checked-local-copy':state==='corrupt'?'content-mismatch':state,name:f.name,objectId:f.id};
  }));
  return {verified:states.filter(i=>i.state==='checked-local-copy').length,total:states.length,
    missingFirst:[...states.filter(i=>i.state!=='checked-local-copy'),...states.filter(i=>i.state==='checked-local-copy')]};
}
const detach=(lesson,path)=>({...lesson,refs:lesson.refs.filter(r=>r.path!==path)});
const fallback=(record,lessonId)=>record?.lessonId===lessonId && record.approved===true ? record.text : null;
test('same display names are distinct, and attaching twice retains one reference to the exact file',async()=>{
 const f=await fixture(),a=await attach(planA,'DEMO/002',f);
 assert.deepEqual(a.refs.map(r=>[r.path,r.id,r.size]),[['DEMO/002','v2',3]]);
 assert.deepEqual(Object.keys(a.refs[0]).sort(),['digest','id','path','size']);
 assert.equal(await attach(a,'DEMO/002',f),a);assert.equal(f.local.size,3);
});
test('a same-size changed reference or bytes is not silently accepted as the selected original',async()=>{
 const f=await fixture(),a=await attach(planA,'DEMO/001',f),v2={...f.catalog[0],id:'new-version'};
 assert.equal((await check(a,{...f,catalog:[v2]})).missingFirst[0].state,'version-changed');
 const newer=new Blob(['AAA']),row={id:'v1',blob:newer,sha256:await sha256(await newer.arrayBuffer())};
 f.local.set('DEMO/001',row);assert.equal((await check(a,f)).missingFirst[0].state,'content-mismatch');
 assert.equal((await check(a,f)).verified,0);
});
test('an absent current listing reveals neither name nor file from an existing local copy',async()=>{
 const f=await fixture(),a=await attach(planA,'DEMO/001',f);
 assert.deepEqual((await check(a,{...f,catalog:[]})).missingFirst,[{state:'unavailable'}]);
});
test('another lesson starts unlinked; an explicitly reselected file needs its own current listing',async()=>{
 const f=await fixture(),a=await attach(planA,'DEMO/001',f),bView={...f,catalog:[f.catalog[1]]};
 assert.equal(await attach(planB,'DEMO/001',bView),planB);
 const b=await attach(planB,'DEMO/002',bView);assert.equal(b.refs[0].id,'v2');
 assert.equal(a.refs[0].id,'v1');assert.equal(b.classroom,'5Б');
});
test('removing a link leaves original content and other lesson unchanged',async()=>{
 const f=await fixture(),a=await attach(planA,'DEMO/001',f),b=await attach(planB,'DEMO/001',f),original=f.local.get('DEMO/001');
 assert.equal(detach(a,'DEMO/001').refs.length,0);assert.equal(b.refs.length,1);
 assert.equal(f.local.get('DEMO/001'),original);assert.equal(await original.blob.text(),'aaa');
});
test('the 2/3 local check leads with the missing item; fallback requires separate explicit review for this lesson',async()=>{
 const f=await fixture();let a=planA;for(const file of f.catalog)a=await attach(a,file.path,f);
 f.local.delete('DEMO/002'); const report=await check(a,f);
 assert.deepEqual([report.verified,report.total,report.missingFirst[0]],[2,3,{state:'missing',name:'Дроби.txt',objectId:'v2'}]);
 assert.equal(fallback(null,a.id),null);const draft={lessonId:a.id,text:'Сравните две полоски.',approved:false};
 assert.equal(fallback(draft,a.id),null);assert.equal(fallback({...draft,approved:true},planB.id),null);
 assert.equal(fallback({...draft,approved:true},a.id),draft.text);
 assert.equal((await check(a,f)).verified,2);
});
