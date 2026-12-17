import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const window={};
vm.runInNewContext(read('assets/js/catalog-search.js'),{window});
const results=(text,kk=false)=>Array.from(window.teacherActions(text,kk,()=>''),a=>a.href);

test('teacher tasks resolve directly in Russian and Kazakh',()=>{
  for(const [q,path] of Object.entries({
    'пульт':'/my#remote','файлы':'/my#tfPanel','құжат':'/my#tfPanel',
    'передать файл':'/my#send','скинуть файл с телефона':'/my#send',
    'принять на ПК':'/my#receive','без интернета':'/my#guide','интернетсіз':'/my#guide',
    'таймер':'/lesson#board','ксп':'/lesson#bundle','ҚМЖ':'/lesson#bundle',
    'ЖИ':'/ai','помощь':'/help','проверить по фото':'/lesson#scan',
    'анализ СОР':'/sor-analysis','проверить работы':'/lesson#scan'
  }))assert.equal(results(q)[0],path,q);
  for(const q of ['СОР','СОЧ','БЖБ','ТЖБ'])assert.deepEqual(results(q,true),['/sor-builder','/sor-analysis']);
});
test('photo checking is distinct from photosynthesis',()=>{
  assert.deepEqual(results('фото'),['/lesson#scan']);
  assert.deepEqual(results('фотосинтез'),[]);
  assert.deepEqual(results(''),[]);
});
test('offline bundle contains the new help page and the search dependencies',()=>{
  const sw=read('sw.js');
  for(const path of ['/help/','/assets/js/catalog-search.js?v=1','/assets/css/catalog-find.css?v=2','/assets/js/fav.js?v=8'])assert.ok(sw.includes('"'+path+'"'),path);
  assert.ok(read('index.html').includes('href="/help" class="hdr-icon hdr-help"'));
  assert.ok(read('index.html').includes('href="/for-teachers/help"'));
  assert.ok(read('help/index.html').includes('href="/my#remote"'));
});
