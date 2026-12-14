import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileName,filePath,extension,types} from '../assets/js/files-store.js';

test('Teacher file names preserve Kazakh, spaces and punctuation and never overwrite one another',()=>{
  const id=crypto.randomUUID();
  for(const name of ['Сабақ № 1 (әіңғұқөһ).DOCX','📚 дроби + 50%.pdf','а'.repeat(245)+'.txt']){
    const p=filePath(id,name);
    assert.ok(p.startsWith(id+'/'));
    const key=p.split('/')[1];
    assert.match(key,/^[a-f0-9-]{36}_[a-zA-Z0-9_-]+$/);
    assert.equal(fileName(key),name);
    assert.notEqual(filePath(id,name),p);
    assert.ok(Object.hasOwn(types,extension(name)));
  }
  assert.throws(()=>filePath(id,'ы'.repeat(400)));
});
test('Teacher account and viewer are part of the offline shell, private content is not',()=>{
  const sw=readFileSync('sw.js','utf8');
  const urls=JSON.parse(/const FILES = (.*);/.exec(sw)[1]);
  for(const path of ['css/teacher-files.css','js/files-config.js','js/files-vendor.js','js/files-store.js','js/teacher-files.js','js/files-google.js','js/offline-folder.js'])
    assert.ok(urls.some(s=>s.startsWith('/assets/'+path+'?v=')));
  assert.ok(!sw.includes('supabase.co'));
});

import {pack,unpack} from '../assets/js/offline-folder.js';
test('Offline folder requires its password and protects filenames and content',async()=>{
  const names=['Құжат 7А.docx','Урок.pdf'];
  const rows=names.map((name,i)=>({name,size:4,date:100+i,path:'secret-id',blob:new Blob(['abc'+i])}));
  const blob=await pack(rows,'example-password',f=>f.blob);
  const text=await blob.text();
  for(const s of [...names,'secret-id','example-password']) assert.ok(!text.includes(s));
  const opened=await unpack(blob,'example-password');
  assert.deepEqual(opened.map(f=>f.name),names);
  assert.equal(await opened[1].blob.text(),'abc1');
  await assert.rejects(unpack(blob,'wrong'));
  await assert.rejects(unpack(blob.slice(0,-1),'example-password'));
  await assert.rejects(unpack(new Blob([blob,'extra']),'example-password'));
  await assert.rejects(pack([{...rows[0],name:'example.html'}],'pass',f=>f.blob));
});
