import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const env = { window: {} };
runInNewContext(readFileSync(new URL('../assets/js/lib.js', import.meta.url), 'utf8'), env);
const { gameSheet, render } = env.window.ULLib;
const raw = 'One | yes | no | maybe | never\nTwo | gold | iron | wood | silver';

test('UL-23: game sheets have stable letter keys, distributed answers and no pipes', () => {
  const {student, teacher} = gameSheet(raw, false);
  assert.ok(!student.includes('|') && !student.includes('Ответы'));
  assert.ok(student.includes('C) yes') && teacher.includes('№1. C) yes'));
  assert.ok(student.includes('D) gold') && teacher.includes('№2. D) gold'));
  assert.equal(gameSheet(raw, true).student, student);
  assert.equal(gameSheet('not a question', false), null);
});

test('UL-23: convert past library records in either language and preserve other sections', () => {
  for (const [label, key] of [['Вопросы для игры','Ответы к игре'],['Ойын сұрақтары','Ойын сұрақтарының жауаптары']]) {
    const html = render('## ' + label + '\n' + raw + '\n## Extra\nMore');
    assert.ok(!html.includes(' | '));
    assert.ok(html.includes('C) yes') && html.includes(key) && html.indexOf('More') < html.indexOf(key));
    assert.ok(render('## ' + label + '\n' + raw).includes(key));
  }
  assert.ok(render('## Other\n' + raw).includes(' | '));
});
