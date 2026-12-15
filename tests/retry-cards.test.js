import test from 'node:test';
import assert from 'node:assert/strict';

// The lesson module reads the interface language when first imported.
globalThis.window = { ULLib: {} };
globalThis.location = { search: '?lang=ru' };
const { immediate } = await import('../lesson/cards.js');
delete globalThis.location;
delete globalThis.window;

test('Fraction retry gives a second example and keeps its solution in the teacher key', () => {
  for (const [topic, question, solution] of [
    ['Сравнение дробей', '1/5 □ 1/9', '1/5 > 1/9'],
    ['Бөлшектерді азайту', '7/9 − 1/6', '11/18'],
    ['Сложение дробей', '1/3 + 1/4', '7/12'],
    ['Ондық бөлшектерді азайту', '1,1 − 0,36', '0,74'],
    ['Сравнение десятичных дробей', '0,56 □ 0,6', '0,56 < 0,60'],
  ]) {
    const parts = immediate({ topic, note: 'Периметр и площадь' });
    assert.ok(parts.retry.includes(question), topic);
    assert.ok(!parts.retry.includes(solution), topic);
    assert.ok(parts.key.includes(solution), topic);
  }
});
