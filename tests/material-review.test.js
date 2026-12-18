import test from 'node:test';
import assert from 'node:assert/strict';
import {schoolIssues,checkScript} from '../assets/js/material-review.js';
const ru={task:'test',lang:'ru',notes:'Два задания, всего 5 баллов.'};
const kk={task:'test',lang:'kk',notes:'2 тапсырма. Барлығы 5 балл.'};
const a='## Задания\n1. Вычислите 1+2. (2 балла)\n2. Назовите сумму 3+2. (3 балла)\nИтого: 5 баллов.\n## Ответы учителю\n1. Три.\n2. Пять.';
const b='## Тапсырмалар\n1. 1+2 мәнін есептеңіз. (2 балл)\n2. 3+2 қосындысын табыңыз. (3 балл)\nБарлығы: 5 балл.\n## Мұғалімге\n1. Үш.\n2. Бес.';
test('explicit numbered counts, declared sums, nonempty answer keys in both languages',()=>{
  for(const [data,text] of [[ru,a],[kk,b]]){
    assert.deepEqual(schoolIssues(data,text),[]);
    assert.ok(schoolIssues(data,text.replace(/\n2\.[^(]+\(3 балл[^)]*\)/u,'')).includes('count'));
    assert.ok(schoolIssues(data,text.replace(': 5',': 9')).includes('points'));
    assert.ok(schoolIssues(data,text.replace(/(## (Ответы учителю|Мұғалімге))[\s\S]*$/,'$1')).includes('key'));
  }
});
test('script hint is limited to substantial Latin-only text and explicit requested RU or KK',()=>{
  assert.equal(checkScript('x = 2 + n','kk'),false);
  assert.equal(checkScript('Find the correct answer for this task','ru'),true);
  assert.equal(checkScript('Пример: print the value in English','ru'),false);
  assert.equal(checkScript('Count the shapes then compare','en'),false);
  assert.deepEqual(schoolIssues({task:'translate',lang:'kk'},'Short English quotation'),[]);
});

test('opposite RU/KK canonical heading evidence vs short mixed or deliberately bilingual',()=>{
  assert.ok(schoolIssues(ru,b).includes('headings'));assert.ok(schoolIssues(kk,a).includes('headings'));
  assert.deepEqual(schoolIssues(ru,a.replace('Вычислите 1+2','Өлше: −4 °C')),[]);
  assert.deepEqual(schoolIssues(kk,b.replace('1+2 мәнін есептеңіз','Найди: 3/4 л')),[]);
});
