import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('UL-33: each grade has a playable Russian and Kazakh story', () => {
  const html = readFileSync(new URL('../app/reading-comprehension.html', import.meta.url), 'utf8');
  const window = {};
  runInNewContext(html.slice(html.indexOf('const STORIES_DATABASE ='), html.indexOf('window.STORIES_DATABASE = STORIES_DATABASE;') + 'window.STORIES_DATABASE = STORIES_DATABASE;'.length), { window });
  const engine = window.ReadingComprehensionEngine;
  for (const lang of ['ru','kz']) {
    for (const grade of [1,2,3,4]) {
      const story = window.STORIES_DATABASE.find(s => s.grade === grade && s.lang === lang);
      assert.ok(story && engine.validateStory(story).isValid, lang + grade);
      const ids = new Set();
      for (const q of story.questions) {
        assert.ok(q.prompt && !ids.has(q.id));
        ids.add(q.id);
        let answer = q.correct;
        if (q.type === 'true_false') answer = q.statements.map(s => s.isTrue);
        else if (q.type === 'sequence') answer = Object.fromEntries(q.items.map(i=>[i.id, i.order]));
        else for (const index of [answer].flat()) assert.ok(q.options[index]);
        assert.equal(engine.evaluateQuestion(q,answer).isCorrect, true, story.id + q.id);
      }
    }
  }
});
