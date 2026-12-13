import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/send-lead.js';

test('UL-20/21: optional contact email and required catalog subject reach the manager', async t => {
  const oldToken = process.env.TELEGRAM_BOT_TOKEN;
  const oldChat = process.env.TELEGRAM_CHAT_ID;
  t.after(() => {
    for (const [k, v] of [['TELEGRAM_BOT_TOKEN', oldToken], ['TELEGRAM_CHAT_ID', oldChat]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  process.env.TELEGRAM_BOT_TOKEN = 'test';
  process.env.TELEGRAM_CHAT_ID = 'test';
  let message;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    message = JSON.parse(options.body).text;
    return Response.json({ok: true});
  });
  for (const [field, value] of [['email','example@example.org'], ['subject','Химия 8 класс']]) {
    const body = new FormData();
    body.set('name', 'Test');
    body.set('phone', '+7 (701) 000-00-00');
    body.set(field, value);
    const result = await POST(new Request('https://example.org', {method:'POST',body}));
    assert.equal(result.status, 200);
    assert.ok(message.includes(value));
    assert.ok(!message.includes(field === 'email' ? 'Предмет:' : 'Email:'));
  }
});
