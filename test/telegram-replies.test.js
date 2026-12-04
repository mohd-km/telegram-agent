import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, Jobs } from '../src/core.js';
import { Bot } from '../src/bot.js';

test('job replies stay anchored and follow-ups use only the selected exchange after restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'telegram-replies-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  store.write('jobs', [{ id: 'legacy', status: 'done', prompt: 'Old job', result: 'Old result' }]);
  const prompts = [];
  const sent = [];
  const replies = new Map([
    ['First topic', 'First answer'],
    ['Second topic', 'Second answer']
  ]);
  const makeBot = () => new Bot({
    allowed: ['1', '2'],
    store,
    jobs: new Jobs(store, async prompt => {
      prompts.push(prompt);
      return replies.get(prompt) || 'Follow-up answer';
    }),
    send: async (chatId, text, markup, { replyTo, onMessage } = {}) => {
      const messageId = 100 + sent.length;
      sent.push({ chatId, text, replyTo, messageId });
      onMessage?.(messageId);
    }
  });
  let bot = makeBot();
  const ask = async (id, text, replyTo, chatId = 1) => {
    await bot.handle({ message: {
      message_id: id,
      chat: { id: chatId, type: 'private' },
      from: { id: chatId },
      text,
      ...(replyTo && { reply_to_message: { message_id: replyTo } })
    } });
    await new Promise(resolve => setImmediate(resolve));
  };
  await ask(10, '/ask First topic');
  await ask(11, '/ask Second topic');
  assert.deepEqual(sent.map(message => message.replyTo), [10, 10, 11, 11]);
  bot = makeBot();
  await ask(12, '/think Continue || Expand', sent[1].messageId);
  for (const [index, followUp] of ['Continue', 'Expand'].entries()) {
    assert.match(prompts[index + 2], /"question":"First topic","answer":"First answer"/);
    assert.ok(prompts[index + 2].endsWith(followUp));
  }
  await ask(13, '/ask About the second request', 11);
  assert.match(prompts.at(-1), /"question":"Second topic","answer":"Second answer"/);
  await ask(14, '/ask Fresh topic');
  await ask(15, '/ask Unknown reply', 99);
  await ask(16, '/ask Different chat', sent[1].messageId, 2);
  assert.deepEqual(prompts.slice(-3), ['Fresh topic', 'Unknown reply', 'Different chat']);
});
