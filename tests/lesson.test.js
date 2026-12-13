import test from 'node:test';
import assert from 'node:assert/strict';
import { groups, localDate, lowestTask, matching, mix, parseBlocks, questions, weakTopics } from '../lesson/model.js';
import { detect, grade, locate, projector } from '../lesson/omr.js';

test('only suggest parallel notes for the same subject and topic', () => {
  const h = [{ grade: '5 «А»', parallel: '5Б', subject: 'Математика', topic: 'Дроби' }];
  const c = { grade: '5Б', subject: 'математика', topic: 'дроби' };
  assert.deepEqual(matching(h, c), h);
  assert.deepEqual(matching(h, { ...c, topic: 'Углы' }), []);
  assert.deepEqual(matching(h, { ...c, subject: 'Физика' }), []);
  assert.deepEqual(matching(h, { ...c, grade: '5А', topic: 'Углы' }), h);
  assert.deepEqual(matching(h, { ...c, grade: '6Б' }), []);
});

test('preserve tagged material, reject missing and duplicate sections', () => {
  for (const [type, keys] of Object.entries(groups)) {
    const text = keys.map((k) => '@@' + k + ' Текст\nЖауап').join('\n');
    assert.equal(parseBlocks(type, text)[keys[0]], 'Текст\nЖауап');
    assert.equal(parseBlocks(type, text.split('\n').slice(2).join('\n')), null);
    assert.equal(parseBlocks(type, text + '\n' + text), null);
  }
  assert.equal(localDate('2026-12-30T12:00:00', 3), '2027-01-02');
});
test('every question has a unique answer after shuffling', () => {
  for (const broken of ['A | 1 | 1', 'X | A | ', 'A', 'A | a | b\ninvalid'])
    assert.equal(questions(broken), null);
  const [input] = questions('2+2 | 4 | 2 | 3');
  for (let i = 0; i < 12; i++) {
    const item = mix(input);
    assert.equal(item.o[item.c], '4');
  }
});
test('focus on weaker goals without including pupil names', () => {
  const tasks = [{ percent: 100 }, { percent: 76 }, { percent: 20 }, { percent: 55 }];
  const results = weakTopics(tasks, ['a', 'b', 'c', 'd']);
  assert.deepEqual(
    results.map((r) => [r.number, r.goal]),
    [
      [3, 'c'],
      [4, 'd'],
    ],
  );
  assert.deepEqual(weakTopics(tasks, [], 100).map((r) => r.number), [3, 4, 2]);
});

test('a good class has no weak topic, only a lowest result', () => {
  const tasks = [{ percent: 99 }, { percent: 85 }];
  assert.equal(weakTopics(tasks, ['a', 'b']).length, 0);
  assert.deepEqual([lowestTask(tasks, ['a', 'b']).number, lowestTask(tasks, ['a', 'b']).goal], [2, 'b']);
  assert.equal(lowestTask([], []), null);
});

test('detect printed corners, ignore ambiguous rows and require teacher review', () => {
  const img = { w: 400, h: 500, g: new Uint8Array(400 * 500).fill(255) };
  function ink(x, y, size) {
    for (let j = y - size; j < y + size; j++) img.g.fill(12, j * 400 + x - size, j * 400 + x + size);
  }
  for (const x of [20, 380]) for (const y of [20, 480]) ink(x, y, 10);
  ink(110, 90, 12);
  ink(185, 129, 12);
  ink(260, 168, 12);
  ink(335, 168, 12);
  ink(335, 441, 12);
  const pts = locate(img);
  assert.equal(pts.length, 4);
  const answers = detect(img, pts, 10);
  assert.deepEqual(answers, ['A', 'B', '?', '?', '?', '?', '?', '?', '?', 'D']);
  assert.equal(grade('ABCD', answers.slice(0, 4)), null);
  assert.deepEqual(grade('ABCD', ['A', 'B', '-', 'A']), [1, 1, 0, 0]);
  assert.equal(grade('ABC', ['A', 'B']), null);
});
test('projection maps skewed paper to the four corners', () => {
  const pts = [
    { x: 101, y: 20 },
    { x: 350, y: 65 },
    { x: 35, y: 455 },
    { x: 380, y: 490 },
  ];
  const project = projector(pts);
  for (const [i, [x, y]] of [
    [20, 20],
    [380, 20],
    [20, 480],
    [380, 480],
  ].entries()) {
    const p = project(x, y);
    assert.ok(Math.hypot(p.x - pts[i].x, p.y - pts[i].y) < 1e-6);
  }
  assert.throws(() => projector([...pts].reverse()));
});
