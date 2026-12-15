import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {selectFiles,makeArchive,verify,inspectCopies} from '../assets/js/lesson-files.js';

const a={name:'Дроби.pdf',classroom:'5А',planned:'2026-12-15',opened:1,path:'a',size:3};
const b={name:'Первый.pptx',classroom:'6Б',opened:5,path:'b',size:2};
test('Tomorrow becomes today at the local date and search combines class and title',()=>{
  const rows=[a,b];
  assert.deepEqual(selectFiles(rows,'tomorrow','5 класс дроби','2026-12-14','2026-12-15'),[a]);
  assert.deepEqual(selectFiles(rows,'today','','2026-12-15'),[a]);
  assert.deepEqual(selectFiles(rows,'class:6Б',''),[b]);
  assert.deepEqual(selectFiles(rows,'recent',''),[b,a]);
  assert.deepEqual(rows,[a,b]);
});
test('Readiness reads the local files and detects missing or partial copies',async()=>{
  const local=new Map([['a',{blob:new Blob(['abc'])}]]);
  assert.deepEqual(await verify([a,b],local),[b.name]);
  local.set('b',{blob:new Blob(['x'])});
  assert.deepEqual(await verify([a,b],local),[b.name]);
  local.set('b',{blob:new Blob(['xy'])});
  assert.deepEqual(await verify([a,b],local),[]);
});
test('ZIP keeps both copies and blocks relative paths',async()=>{
  const zip=await makeArchive([a,a,{name:'../test.txt'}],()=>new Blob(['abc']));
  const entries=unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.equal(Object.keys(entries).length,3);
  assert.ok(Object.keys(entries).every(n=>!n.includes('/')));
  assert.equal(new TextDecoder().decode(entries[a.name]),'abc');
});
test('Board, PDF worker and guide are cached and file sharing is a multipart POST',()=>{
  const sw=readFileSync('sw.js','utf8');
  const files=JSON.parse(/const FILES = (.*);/.exec(sw)[1]);
  for(const file of ['js/lesson-board.js','js/lesson-guide.js','js/lesson-files.js','js/lesson-zip.js','pdfjs/pdf.min.mjs','pdfjs/pdf.worker.min.mjs']){
    assert.ok(files.some(s=>s.startsWith('/assets/'+file+'?v=')));
  }
  const {share_target:t}=JSON.parse(readFileSync('manifest.webmanifest','utf8'));
  assert.equal(t.method,'POST');assert.equal(t.enctype,'multipart/form-data');
  assert.ok(sw.includes(t.action));
});

test('Offline readiness rejects a different version even at equal byte length',async()=>{
  const local=new Map([['a',{id:'old',blob:new Blob(['abc'])}]]);
  assert.deepEqual(await verify([{...a,id:'new'}],local),[a.name]);
  assert.deepEqual(await verify([{...a,id:'old'}],local),[]);
});

test('Readiness distinguishes duplicate names and unreadable copies by path',async()=>{
  const rows=[a,{...a,path:'b'},{...a,path:'c'}];
  const local=new Map([
    ['a',{blob:new Blob(['abc'])}],
    ['b',{blob:{size:3,arrayBuffer:async()=>{throw Error('unreadable');}}}]
  ]);
  const report=await inspectCopies(rows,local);
  assert.deepEqual(report.map(({file,available})=>[file.path,available]),[['a',true],['b',false],['c',false]]);
});
