import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const env={window:{},TextEncoder,TextDecoder,atob,btoa};
vm.runInNewContext(readFileSync(new URL('../assets/js/quiz-link.js',import.meta.url),'utf8'),env);
const Q=env.window.ULQuizLink,enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const input={t:'Бөлшек Әә',q:[{q:'½ мен 3/4',o:['бір','бір','2'],c:1}],p:0};
test('new and historical links round-trip unchanged, including original duplicate options',()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(Q.decode('#d='+Q.encode(input)))),input);
  assert.equal(Q.decode('#old=1&d='+enc(input)+'&x=1').q[0].c,1);
  assert.equal(Q.decode('#d='+Buffer.from(JSON.stringify(input)).toString('base64')).t,input.t);
  const long={...input,q:Array.from({length:30},()=>({q:'ә'.repeat(198),o:['қ'.repeat(120),'і'.repeat(120),'ұ'.repeat(120),'ө'.repeat(120)],c:0}))};
  assert.equal(Q.encode(long),null);assert.equal(Q.decode('#d='+enc(long)).q.length,30);
});
test('malformed or over-cap links fail closed before gameplay, harmless synthetic variants',()=>{
  for(const row of [null,'wrong',{q:'Один?',o:'нет',c:0},{q:'?',o:['a',''],c:0},{q:'?',o:['a','b'],c:2},{q:'?',o:['a','b'],c:-1},{q:'?',o:['a','b'],c:'0'},{q:'?',o:['a',{}],c:0}]){
    assert.equal(Q.decode('#d='+enc({t:'synthetic',q:[row]})),null);
  }
  for(const hash of ['','#d=***','#d=AA','#d='+'a'.repeat(Q.readMax+1)])assert.equal(Q.decode(hash),null);
});
