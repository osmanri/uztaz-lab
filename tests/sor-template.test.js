import test from 'node:test';
import assert from 'node:assert/strict';
import { example, assessmentTemplate, readTemplate, workFromTemplate, total } from '../assets/js/sor-model.js';

test('Template round trip strips private fields and creates fresh work and tasks',()=>{
  for (const lang of ['ru','kk']) {
    const work=example(lang);
    Object.assign(work,{grade:'PRIVATE',note:'PRIVATE',students:['PRIVATE'],results:[{name:'PRIVATE'}]});
    Object.assign(work.tasks[0],{answerA:'PRIVATE',textB:'PRIVATE',answerB:'PRIVATE',goal:'PRIVATE',criterion:'PRIVATE'});
    work.tasks[0].textA+=' Ответ: PRIVATE';
    work.tasks[0].descriptors[0].text='PRIVATE';
    const original=JSON.stringify(work);
    const data=assessmentTemplate(work);
    assert.ok(!JSON.stringify(data).includes('PRIVATE'));
    const next=workFromTemplate(data);
    assert.equal(total(next),total(work));
    assert.equal(next.grade,'');
    assert.notEqual(work.id,next.id);
    assert.notEqual(work.tasks[0].id,next.tasks[0].id);
    assert.ok(next.tasks.every(t=>!t.answerA&&!t.answerB&&!t.textB));
    data.tasks[0].text='changed';
    assert.equal(JSON.stringify(work),original);
  }
});

test('Rejects unknown fields, invalid scores, oversized files and unsupported versions',()=>{
  const valid=assessmentTemplate(example('ru'));
  for(const patch of [{grade:'5A'},{format:'other'},{tasks:[]},{tasks:[{text:'?',points:[21]}]},
    {tasks:[{text:'?',points:[1],answerA:'secret'}]},{tasks:[{text:'?',points:[1.5]}]}]){
    assert.throws(()=>readTemplate(JSON.stringify({...valid,...patch})));
  }
  assert.throws(()=>readTemplate(' '.repeat(1024*1024+1)));
  assert.throws(()=>readTemplate('{'));
});
