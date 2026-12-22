import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const files=(dir,ext)=>readdirSync(new URL('../'+dir,import.meta.url)).filter(x=>x.endsWith(ext));
const allowed=new Set(['ul_lang','lang','ustazlab_math_loto_lang']);
const calls=/(^|[^\w.])(?:window\.)?(?:localStorage|sessionStorage)\s*\.\s*(?:getItem|setItem|removeItem|clear|key)\s*\(\s*([^\n]*)/gm;
function rawCalls(s){return [...s.matchAll(calls)].map(m=>m[2]);}
function key(s){return /^(['"])(.*?)\1/.exec(s)?.[2];}
test('47 tools load scoped storage before inline data operations; raw storage is language only',()=>{
  const pages=files('app/','.html');assert.equal(pages.length,47);
  for(const file of pages){
    const s=read('app/'+file);const first=s.match(/<script\b[^>]*>/i)?.[0]||'';
    assert.match(first,/src="\/assets\/js\/private-storage\.js\?v=4"/,file);
    for(const call of rawCalls(s))assert.ok(allowed.has(key(call)),`${file}: unsafe raw storage ${call.slice(0,80)}`);
  }
});
test('scoped application boot is included in generated offline worker',()=>{
  const sw=read('sw.js');assert.match(sw,/\/assets\/js\/private-storage\.js\?v=4/);
  assert.doesNotMatch(read('assets/js/shell.js'),/\b(?:localStorage|sessionStorage)\s*\.\s*clear\s*\(/);
  assert.doesNotMatch(read('assets/js/shell.js'),/indexedDB\.deleteDatabase\(['"]teacher-files['"]\)/);
});
