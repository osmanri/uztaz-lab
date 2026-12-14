import test from 'node:test';
import assert from 'node:assert/strict';
import { clipboard, evaluate, settingsError, score, summarize } from '../assets/js/score-model.js';

const scale = [40,65,85];
const result = v => evaluate([v],[20],scale,false);

test('a column of ratios represents three pupils, not six', () => {
  const rows = clipboard('15/20\r\n10/20\r\n8/20\r\n',false,1,1);
  const totals = summarize(rows.map(r => result(r[1])),[20]);
  assert.equal(totals.n,3);
  assert.equal(totals.avgP,55);
  assert.equal(totals.kach,33.3);
  assert.equal(totals.usp,100);
});

test('no partial numbers, negatives, incompatible maxima or rounded marks', () => {
  for (const v of ['-1','-0','15,10,8','20/21','12/0','15abc','','21','12.003','1e1']) {
    assert.ok(score(v,20).error, v);
  }
  assert.equal(score(' 12,5 / 20 ',20).value,12.5);
  assert.equal(score('4.5',20,true).error,'mark');
  assert.equal(score('4',20,true).value,4);
});

test('zero participates, absent pupils do not', () => {
  const t = summarize(['0','8','13','17','20','Н','Ж'].map(result),[20]);
  assert.deepEqual([t.n,t.absent,t.usp,t.kach,t.sou,t.avgMark],[5,2,80,60,63.2,3.8]);
  assert.equal(summarize([result('Н')],[20]),null);
});

test('validate options and use exact thresholds', () => {
  assert.equal(settingsError([5,5,10],scale),undefined);
  for (const t of [[0,65,85],[65,65,85],[60,45,75],[40,65,101],[40,50.1,95],[NaN,65,85]]) {
    assert.equal(settingsError([20],t),'scale');
  }
  for (const m of [[0],[NaN],[2.5],[100,101]]) assert.equal(settingsError(m,scale),'maximum');
  assert.equal(result('16.99').mark,4);
  assert.equal(evaluate(['12'],[20],[50,60,70],false).mark,4);
});

test('task totals, incomplete rows, absence, per-task averages and zero counts', () => {
  const task = values => evaluate(values,[5,5,10],scale,false);
  assert.equal(task(['4','','7']).error,'missing');
  assert.equal(task(['Н','1','']).error,'absence');
  assert.equal(task(['4','6','7']).index,1);
  const t = summarize([task(['5','2','10']),task(['4','0','8']),task(['Н','',''])],[5,5,10]);
  assert.deepEqual(t.tasks.map(x=>x.percent),[90,20,90]);
  assert.equal(t.tasks[1].zero,1);
  assert.equal(t.g[5],1);
  assert.equal(t.g[3],1);
});

test('pasting columns keeps empty cells and rejects ambiguous layouts', () => {
  assert.deepEqual(clipboard('ФИО\tБалл\nАлия\t15/20\nМарат\t',false,1,0),[['Алия','15/20'],['Марат','']]);
  assert.deepEqual(clipboard('11 12 13',false,1,0).map(r=>r[1]),['11','12','13']);
  assert.deepEqual(clipboard('Алия А. 15/20',false,1,0),[['Алия А.','15/20']]);
  assert.deepEqual(clipboard('4\t\t9',false,3,1)[0].slice(1),['4','','9']);
  assert.throws(()=>clipboard('12\t14',false,1,0));
  assert.throws(()=>clipboard('Алия\t1\t2',false,1,0));
});

test('school input skips only a known header and keeps an invalid first score', () => {
  assert.deepEqual(clipboard('Класс;Предмет;Балл\n7А;Алгебра;12',true,1,0),[['7А','Алгебра','','12']]);
  assert.deepEqual(clipboard('7А;Физика;Тест;?\n7Б;Физика;15',true,1,0)[0],['7А','Физика','Тест','?']);
});

test('UL-16: distinguish a single task from a total score', () => {
  const rows = ['0','10','20','Н'].map(result);
  assert.deepEqual(summarize(rows, [20], true).tasks, [{max:20,percent:50,zero:1}]);
  assert.deepEqual(summarize(rows, [20], false).tasks, []);
});

test('Excel blank rows only clear pasted scores, preserving names and adjacent tasks', () => {
  const rows = clipboard('0\r\n\r\nЖ\r\n', false, 3, 2);
  const updated = rows.map(row => Object.assign(['Алия','3','4','5'], row));
  assert.deepEqual(updated, ['0','','Ж'].map(v => ['Алия','3',v,'5']));
  assert.deepEqual(Object.assign(['Алия','4','5'],clipboard('\t',false,2,1)[0]), ['Алия','','']);
  assert.equal(clipboard('Н\n0',false,3,0)[0][1],'Н');
  assert.equal(clipboard('0\n\n',false,1,1).length,2);
});
