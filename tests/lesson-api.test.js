import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/ai.js';

test('worksheet tasks use the configured AI handler and respect the existing limits', async (t) => {
  const env = process.env;
  const mock = { GEMINI_API_KEY: 'local-test', GEMINI_MODELS: 'test', FREE_ORDER: 'gemini' };
  const previous = Object.fromEntries(Object.keys(mock).map((k) => [k, env[k]]));
  Object.assign(env, mock);
  t.after(() => {
    for (const [k, v] of Object.entries(previous))
      if (v === undefined) delete env[k];
      else env[k] = v;
  });
  const prompts = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (!url.includes('generativelanguage.googleapis.com')) throw Error('network disabled');
    prompts.push(JSON.parse(opts.body).contents[0].parts[0].text);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'material' }] } }] });
  });
  const send = (body) =>
    POST(new Request('https://example.test/api/ai', { method: 'POST', body: JSON.stringify(body) }));
  const ctx = { topic: 'Тақырып', lang: 'kk', subject: 'Математика', grade: '5А' };
  assert.equal((await send({ task: 'docgame', source: 'abc' })).status, 400);
  assert.equal((await send({ task: 'bundle' })).status, 400);
  assert.equal((await send({ task: 'constructor', ...ctx })).status, 400);
  for (const [task, expected] of [
    ['bundle', '@@slides'],
    ['week', '@@day5'],
    ['bridge', '@@retry'],
    ['docgame', 'правильный ответ'],
  ]) {
    const res = await send({ ...ctx, task, source: 'Пример тестового задания' });
    assert.equal((await res.json()).text, 'material');
    assert.ok(prompts.at(-1).includes(expected));
    assert.ok(prompts.at(-1).includes('казахский'));
  }
  for (let n = 0; n < 2; n++) assert.equal((await send({ ...ctx, task: 'bundle' })).status, 200);
  assert.equal((await send({ ...ctx, task: 'bundle' })).status, 429);
});
