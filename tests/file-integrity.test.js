import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectCopy,inspectCopies,sha256} from '../assets/js/lesson-files.js';
const file={path:'synthetic/row',name:'lesson.txt',id:'mock-A08',size:5};
const clean=new Blob(['clean']),bad=new Blob(['other']);
const hash=createHash('sha256').update('clean').digest('hex');
test('A08: three separate outcomes, exact same length, malformed known digest cannot become legacy',async()=>{
  for(const [f,r,wanted] of [
    [file,null,'missing'],[file,{blob:clean},'legacy'],[file,{blob:new Blob(['shorter'])},'different'],
    [{...file,sha256:hash},{blob:bad},'corrupt'],[file,{blob:bad,sha256:hash},'corrupt'],
    [{...file,sha256:hash},{blob:clean,sha256:hash.toUpperCase()},'verified'],
    [{...file,sha256:hash},{blob:clean,sha256:'bad'},'unverified'],[file,{blob:clean,id:'other'},'different'],
    [file,{blob:{size:5,arrayBuffer:async()=>{throw Error('read');}}},'unreadable']]){
    assert.equal(await inspectCopy(f,r),wanted);
  }
  assert.equal(await sha256(await clean.arrayBuffer()),hash);
  const original={blob:clean};const map=new Map([[file.path,original]]);
  assert.equal((await inspectCopies([file],map))[0].available,true);
  assert.deepEqual(Object.keys(original),['blob']);
});
