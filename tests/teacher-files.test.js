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
  for(const path of ['css/teacher-files.css','js/files-config.js','js/files-vendor.js','js/files-store.js','js/teacher-files.js'])
    assert.ok(urls.some(s=>s.startsWith('/assets/'+path+'?v=')));
  assert.ok(!sw.includes('supabase.co'));
});
