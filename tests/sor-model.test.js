import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, findExample, parseAnswer, format, shiftNumbers, variantB, check, example, studentHtml, teacherHtml, total, parseVariantLines, parseWorkLines, frac } from '../assets/js/sor-model.js';

test('exact arithmetic with fractions and school signs', () => {
  assert.deepEqual(evaluate('1/4 + 1/6'), frac(5, 12));
  assert.deepEqual(evaluate('5/6 - 1/4'), frac(7, 12));
  assert.deepEqual(evaluate('12 : 4 × 3'), frac(9));
  assert.deepEqual(evaluate('2 · (3 + 4)'), frac(14));
  assert.deepEqual(evaluate('0,5 + 1,25'), frac(7, 4));
  assert.deepEqual(evaluate('2^3 - 1'), frac(7));
  assert.equal(evaluate('x + 1/3'), null);
  assert.equal(evaluate('5 / 0'), null);
});
test('the example inside a task, matched to the answer', () => {
  assert.equal(findExample('Вычислите: 2/9 + 5/9', '7/9').text, '2/9 + 5/9');
  assert.equal(findExample('Задание 1: 2/9 + 5/9', '7/9').text, '2/9 + 5/9');
  assert.equal(findExample('Сравните 3/4 и 5/8'), null);
  assert.equal(findExample('Найдите x, если x + 1/3 = 5/6'), null);
});
test('answers are read and written in the teacher\'s style', () => {
  assert.deepEqual(parseAnswer('1 1/2'), frac(3, 2));
  assert.deepEqual(parseAnswer('0,75'), frac(3, 4));
  assert.deepEqual(parseAnswer('12 см'), frac(12));
  assert.equal(format(frac(3, 4), '0,5'), '0,75');
  assert.equal(format(frac(3, 2), '1 1/4'), '1 1/2');
  assert.equal(format(frac(5, 12), '7/9'), '5/12');
  assert.equal(format(frac(1, 3), '0,5'), '1/3');
});
test('variant B changes numbers, keeps fractions proper and computes the answer', () => {
  const b = variantB({ textA: 'Вычислите: 1/4 + 1/6', answerA: '5/12' });
  assert.ok(b.changed && b.computed);
  const ex = findExample(b.textB);
  assert.equal(format(ex.value, '5/12'), b.answerB);
  for (const m of b.textB.matchAll(/(\d+)\/(\d+)/g)) assert.ok(+m[1] < +m[2]);
  const ex4 = { textA: 'Утром прочитал 2/7 книги, вечером 3/14. Какую часть прочитал? (2/7 + 3/14)', answerA: '1/2' };
  for (let seed = 1; seed < 30; seed++) {
    const v = variantB(ex4, seed);
    const fr = [...v.textB.matchAll(/\d+\/\d+/g)].map((m) => m[0]);
    assert.equal(fr[0], fr[2]); assert.equal(fr[1], fr[3]);              // the same number changes the same way
    const val = findExample(v.textB).value;
    assert.ok(val.n > 0 && val.n < val.d, v.textB);                         // still a part of the book
    const sub = variantB({ textA: 'Вычислите: 5/6 - 1/4', answerA: '7/12' }, seed);
    assert.ok(!sub.answerB.startsWith('-'), sub.textB);                      // no negative answers for a positive task
    const lcd = variantB({ textA: 'Вычислите: 1/4 + 1/6', answerA: '5/12' }, seed);
    const [d1, d2] = [...lcd.textB.matchAll(/\/(\d+)/g)].map((m) => +m[1]);
    assert.ok(d1 !== d2 && [2, 3, 5, 7].some((p) => d1 % p === 0 && d2 % p === 0), lcd.textB);   // common denominator is not the product
    const whole = variantB({ textA: 'Вычислите 12 : 4 × 3', answerA: '9' }, seed);
    assert.ok(/^\d+$/.test(whole.answerB), whole.textB + ' = ' + whole.answerB);
  }
  const word = variantB({ textA: 'Сравните 3/4 и 5/8', answerA: '3/4 > 5/8' });
  assert.equal(word.computed, false);
  assert.equal(shiftNumbers('0 и 1 остаются'), '0 и 1 остаются');
});
test('the example work is complete and consistent', () => {
  const w = example();
  w.tasks.forEach((t, i) => Object.assign(t, variantB(t, i + 1)));
  const problems = check(w);
  assert.deepEqual(problems.filter((p) => p.level === 'error'), []);
  assert.equal(total(w), 8);
});
test('the check finds wrong answers, missing parts and answers visible to students', () => {
  const w = example();
  w.tasks[0].answerA = '8/9';
  w.tasks[1].textB = '';
  w.tasks[2].textA = 'Вычислите 5/6 - 1/4. Ответ 7/12';
  w.tasks[3].descriptors[0].points = 0;
  const p = check(w).map((x) => x.task + ':' + x.field);
  assert.ok(p.includes('0:answerA'));
  assert.ok(p.includes('1:textB'));
  assert.ok(p.includes('2:textA'));
  assert.ok(p.includes('3:p0'));
});
test('the student sheet has no answers or descriptors; the teacher copy has both keys', () => {
  const w = example();
  w.tasks.forEach((t, i) => Object.assign(t, variantB(t, i + 1)));
  const s = studentHtml(w, 'A');
  for (const t of w.tasks) {
    assert.ok(!s.includes(t.criterion));
    for (const d of t.descriptors) assert.ok(!s.includes(d.text));
  }
  assert.ok(!s.includes('5/12'));
  const k = teacherHtml(w);
  assert.ok(k.includes('5/12') && k.includes(w.tasks[1].answerB) && k.includes('Схема выставления баллов'));
});
test('AI lines are parsed strictly', () => {
  assert.deepEqual(parseVariantLines('@@1 | 3/8 + 1/8 | 1/2\nмусор\n@@9 | x | y', 2), { 0: { textB: '3/8 + 1/8', answerB: '1/2' } });
  const t = parseWorkLines('@@task | 5.1.2.1 цель | Знание | критерий | Вычислите 1/2 + 1/4 | 3/4 | приводит = 1; складывает = 1\n@@task | битая строка');
  assert.equal(t.length, 1);
  assert.equal(t[0].descriptors.length, 2);
});
